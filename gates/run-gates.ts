// Gates on the files of a run (spec/protocol.md, section 6): verdict-enum, no-merged-verdict,
// judge-isolation, advocate-isolation, format, citations and budget-sums.
// Each returns one line per problem; an empty list means the gate passes.

import { readFileSync } from "node:fs";
import { ARGUMENTS_TITLE, argumentHeading, readPrompt } from "../netlify/lib/agent-input.ts";
import { sumUsage, type Usage } from "../netlify/lib/openrouter.ts";
import { VERDICTS, citationProblems, citedFacts, formatProblems, parseSections } from "../netlify/lib/output.ts";
import { protocolMarkdown, type Budget, type Protocol } from "../netlify/lib/protocol.ts";
import { ADVOCATES, JUDGES, ROLES, type Kind } from "../netlify/lib/roles.ts";
import type { CallRow } from "../netlify/lib/store.ts";

export type StoredCall = Pick<CallRow, "role_id" | "model" | "prompt_version" | "input" | "output" | "attempts">;

export interface RunFiles {
  protocol: Protocol;
  budget: Budget;
  calls: StoredCall[];
  /** The text of protocol.md. */
  markdown: string;
}

const lf = (text: string) => text.replace(/\r\n/g, "\n");

const entries = ({ protocol }: RunFiles) => [
  ...protocol.advocates.map((e) => ({ ...e, kind: "advocate" as const })),
  ...protocol.rulings.map((e) => ({ ...e, kind: "judge" as const })),
];

export function checkVerdictEnum({ protocol }: RunFiles): string[] {
  return protocol.rulings
    .filter((r) => !VERDICTS.includes(r.verdict) || r.verdict !== r.sections.verdict)
    .map((r) => `verdict-enum: ${r.id} has the verdict "${r.verdict}"`);
}

// Every field a run's files may hold. A combined verdict fails under any name, because it is not on the list.
const ENTRY = ["id", "model", "prompt_version", "sections", "cited_facts"];
const USAGE = ["prompt_tokens", "completion_tokens", "total_tokens", "cost_usd"];
const JUDGE_SECTIONS = ["verdict", "main_principle", "reasons", "strongest_objection", "doubt"];
const ADVOCATE_SECTIONS = ["position", "argument", "strongest_point_against", "doubt", "closing"];

export function checkNoMergedVerdict({ protocol, budget, markdown }: RunFiles): string[] {
  const problems: string[] = [];
  const allow = (where: string, value: object, fields: string[]) => {
    for (const key of Object.keys(value)) {
      if (!fields.includes(key)) problems.push(`no-merged-verdict: unknown field "${key}" in ${where}`);
    }
  };
  allow("the protocol", protocol, [
    "run_id", "started_at", "finished_at", "status", "charge_sheet", "advocates", "rulings", "failures",
  ]);
  allow("the charge sheet record", protocol.charge_sheet, ["case_id", "version"]);
  for (const a of protocol.advocates) {
    allow(a.id, a, [...ENTRY, "side"]);
    allow(`the sections of ${a.id}`, a.sections, ADVOCATE_SECTIONS);
  }
  for (const r of protocol.rulings) {
    allow(r.id, r, [...ENTRY, "verdict"]);
    allow(`the sections of ${r.id}`, r.sections, JUDGE_SECTIONS);
  }
  for (const f of protocol.failures) allow("a failure", f, ["role_id", "reason"]);
  allow("the budget", budget, ["run_id", "calls", "totals"]);
  allow("the budget totals", budget.totals, USAGE);
  for (const c of budget.calls) allow("a budget line", c, ["role_id", "model", "latency_ms", "attempts", ...USAGE]);

  // A judge or advocate is missing only when the protocol says it failed, and only in an incomplete run.
  const failed = new Set(protocol.failures.map((f) => f.role_id));
  const present = (roles: readonly { id: string }[]) => roles.map((r) => r.id).filter((id) => !failed.has(id));
  const same = (found: { id: string }[], roles: readonly { id: string }[]) =>
    found.map((e) => e.id).join() === present(roles).join();
  if (!same(protocol.rulings, JUDGES)) {
    problems.push("no-merged-verdict: the rulings are not exactly those of judges A, B, C, in that order");
  }
  if (!same(protocol.advocates, ADVOCATES)) {
    problems.push("no-merged-verdict: the arguments are not exactly those of the 4 advocates, in order");
  }
  if ((protocol.status === "complete") !== (failed.size === 0)) {
    problems.push(`no-merged-verdict: the run is "${protocol.status}" with ${failed.size} failures`);
  }
  if (lf(markdown) !== protocolMarkdown(protocol)) {
    problems.push("no-merged-verdict: protocol.md is not the same content as protocol.json");
  }
  return problems;
}

/**
 * Takes the texts an agent may see out of its stored input. Each must be there word for word, and nothing but the
 * known headings may be left. So any other text fails, even a single line with another judge's verdict.
 */
function isolationProblems(files: RunFiles, kind: Kind, gate: string): string[] {
  const sheet = readFileSync("spec/charge-sheet.json", "utf8");
  const problems: string[] = [];
  const agents = ROLES.filter((role) => role.kind === kind).map((role) => role.id);
  const inProtocol = entries(files).map((e) => e.id);

  for (const id of agents) {
    const call = files.calls.find((c) => c.role_id === id);
    if (!call) {
      if (inProtocol.includes(id)) problems.push(`${gate}: the stored input of ${id} is missing`);
      continue;
    }
    const allowed = [readPrompt(".", kind, id, call.prompt_version), sheet];
    const headings: string[] = [];
    if (kind === "judge") {
      headings.push(ARGUMENTS_TITLE, ...ADVOCATES.map(argumentHeading));
      allowed.push(...ADVOCATES.map((a) => files.calls.find((c) => c.role_id === a.id)?.output ?? "(no argument)"));
    }
    let rest = call.input.map((message) => lf(message.content)).join("\n");
    const absent = allowed.filter((text) => {
      const at = rest.indexOf(lf(text));
      if (at < 0) return true;
      rest = `${rest.slice(0, at)}\n${rest.slice(at + lf(text).length)}`;
      return false;
    });
    const extra = rest.split("\n").filter((line) => line.trim() !== "" && !headings.includes(line));
    if (absent.length > 0) problems.push(`${gate}: the input of ${id} lacks a text it must hold, or holds it changed`);
    else if (extra.length > 0) problems.push(`${gate}: the input of ${id} holds other text: "${extra[0]!.slice(0, 80)}"`);
  }
  return problems;
}

export const checkAdvocateIsolation = (files: RunFiles) => isolationProblems(files, "advocate", "advocate-isolation");
export const checkJudgeIsolation = (files: RunFiles) => isolationProblems(files, "judge", "judge-isolation");

export function checkFormat(files: RunFiles): string[] {
  const sides = files.protocol.advocates
    .filter(({ id, side }) => ADVOCATES.find((a) => a.id === id)?.side !== side)
    .map(({ id, side }) => `format: ${id}: is not on the side "${side}"`);
  return sides.concat(entries(files).flatMap(({ id, kind, sections, model, prompt_version, cited_facts }) => {
    const call = files.calls.find((c) => c.role_id === id);
    const output = call?.output ?? "";
    const { sections: written, repeated } = parseSections(kind, output);
    const problems = [...repeated, ...formatProblems(kind, sections)];
    if (model !== call?.model) problems.push("the protocol names another model than the stored call");
    if (prompt_version !== call?.prompt_version) problems.push("the protocol names another prompt version");
    if (cited_facts.join() !== citedFacts(output).join()) problems.push("the cited facts are not those of the answer");
    if (problems.length === 0 && Object.keys(sections).some((key) => sections[key] !== written[key])) {
      problems.push("the protocol differs from what the agent wrote");
    }
    return problems.map((problem) => `format: ${id}: ${problem}`);
  }));
}

export function checkCitations(files: RunFiles): string[] {
  return entries(files).flatMap(({ id, kind, sections }) =>
    citationProblems(kind, sections).map((problem) => `citations: ${id}: ${problem}`),
  );
}

export function checkBudgetSums({ protocol, budget, calls }: RunFiles): string[] {
  const problems: string[] = [];
  const differs = (a: Usage, b: Usage) =>
    USAGE.some((field) => {
      const [x, y] = [a[field as keyof Usage], b[field as keyof Usage]];
      return x === null || y === null ? x !== y : Math.abs(x - y) > 1e-9;
    });
  const lines = budget.calls.map((line) => line.role_id);
  // Failed calls used tokens too, so every stored call needs its line.
  const called = [...protocol.advocates, ...protocol.rulings].map((e) => e.id).concat(calls.map((c) => c.role_id));
  for (const id of new Set(called)) {
    if (lines.filter((role) => role === id).length !== 1) problems.push(`budget-sums: ${id} has no single budget line`);
  }
  for (const line of budget.calls) {
    const call = calls.find((c) => c.role_id === line.role_id);
    if (!call || differs(line, sumUsage(call.attempts)) || line.attempts !== call.attempts.length || line.model !== call.model) {
      problems.push(`budget-sums: the line of ${line.role_id} differs from its stored call`);
    }
  }
  if (differs(budget.totals, sumUsage(budget.calls))) {
    problems.push("budget-sums: the totals differ from the sum of the calls");
  }
  return problems;
}

export function checkRun(files: RunFiles): string[] {
  return [
    checkVerdictEnum, checkNoMergedVerdict, checkJudgeIsolation, checkAdvocateIsolation,
    checkFormat, checkCitations, checkBudgetSums,
  ].flatMap((check) => check(files));
}
