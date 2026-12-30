// Builds the protocol and the budget from stored calls. No model is called here (NM-1, NM-2).

import { sumUsage, type Usage } from "./openrouter.ts";
import { SECTIONS, citedFacts, parseSections, type Sections } from "./output.ts";
import { ADVOCATES, JUDGES, ROLES } from "./roles.ts";
import { STALE_MS, type CallRow, type RunRow } from "./store.ts";

interface Entry {
  id: string;
  model: string;
  prompt_version: number;
  sections: Sections;
  cited_facts: string[];
}

export interface Protocol {
  run_id: string;
  started_at: string;
  finished_at: string;
  status: "complete" | "incomplete";
  charge_sheet: { case_id: string; version: string };
  advocates: (Entry & { side: string })[];
  rulings: (Entry & { verdict: string })[];
  failures: { role_id: string; reason: string }[];
}

export interface BudgetLine extends Usage {
  role_id: string;
  model: string;
  latency_ms: number;
  attempts: number;
}

export interface Budget {
  run_id: string;
  calls: BudgetLine[];
  totals: Usage;
}

function entry(call: CallRow, kind: "advocate" | "judge"): Entry {
  return {
    id: call.role_id,
    model: call.model,
    prompt_version: call.prompt_version,
    sections: parseSections(kind, call.output!).sections,
    cited_facts: citedFacts(call.output!),
  };
}

export const isRunning = (call: CallRow, now: number) =>
  call.status === "running" && now - Date.parse(call.started_at) < STALE_MS;

function failureReason(call: CallRow | undefined, kind: "advocate" | "judge"): string {
  if (call) return call.failure_reason ?? "the call did not finish";
  return kind === "judge" ? "not started" : "not called";
}

export function buildProtocol(run: RunRow, calls: CallRow[], finishedAt: string): Protocol {
  const complete = (id: string) => calls.filter((c) => c.role_id === id && c.status === "complete");
  const failures = ROLES.filter(({ id }) => complete(id).length === 0).map(({ id, kind }) => ({
    role_id: id,
    reason: failureReason(calls.find((c) => c.role_id === id), kind),
  }));
  return {
    run_id: run.id,
    started_at: run.started_at,
    finished_at: finishedAt,
    status: failures.length === 0 ? "complete" : "incomplete",
    charge_sheet: { case_id: run.case_id, version: run.charge_sheet_version },
    advocates: ADVOCATES.flatMap(({ id, side }) =>
      complete(id).map((call) => {
        const { id: roleId, ...rest } = entry(call, "advocate");
        return { id: roleId, side, ...rest };
      }),
    ),
    rulings: JUDGES.flatMap(({ id }) =>
      complete(id).map((call) => {
        const { sections, cited_facts, ...rest } = entry(call, "judge");
        return { ...rest, verdict: sections.verdict!, sections, cited_facts };
      }),
    ),
    failures,
  };
}

/** One line per call, failed ones included. null means the router reported no number. */
export function buildBudget(runId: string, calls: CallRow[]): Budget {
  const lines = ROLES.flatMap(({ id }) => calls.filter((c) => c.role_id === id)).map((call) => ({
    role_id: call.role_id,
    model: call.model,
    ...sumUsage(call.attempts),
    latency_ms: call.attempts.reduce((sum, attempt) => sum + attempt.latency_ms, 0),
    attempts: call.attempts.length,
  }));
  return { run_id: runId, calls: lines, totals: sumUsage(lines) };
}

/** Why a stored protocol and budget may not be exported with these calls: the run was resumed after it was closed. */
export function exportProblems(protocol: Protocol, budget: Budget, calls: CallRow[]): string[] {
  const running = calls.filter((call) => isRunning(call, Date.now())).map((call) => call.role_id);
  if (running.length > 0) return [`still running: ${running.join(", ")}`];
  const inProtocol = [...protocol.advocates, ...protocol.rulings].map((entry) => entry.id);
  return calls
    .filter((call) => {
      const line = budget.calls.find((l) => l.role_id === call.role_id);
      const complete = call.status === "complete";
      return complete !== inProtocol.includes(call.role_id) || line?.attempts !== call.attempts.length;
    })
    .map((call) => `${call.role_id} changed after the run was closed; close the run again`);
}

const nameOf = (id: string) => ROLES.find((role) => role.id === id)?.name ?? id;
const cell = (text: string) => text.replace(/\|/g, "\\|").replace(/\n+/g, "<br>");
const row = (cells: string[]) => `| ${cells.join(" | ")} |`.replace("|  |", "| |");

/** The same content as protocol.json, for reading: the 3 rulings side by side, then the 4 arguments. */
export function protocolMarkdown(protocol: Protocol): string {
  const { charge_sheet: sheet, advocates, rulings, failures } = protocol;
  const lines = [
    `# Protocol of run ${protocol.run_id}`,
    "",
    `- Case: ${sheet.case_id}, charge sheet version ${sheet.version}`,
    `- Started: ${protocol.started_at}`,
    `- Finished: ${protocol.finished_at}`,
    `- Status: ${protocol.status}`,
    "",
    "## Rulings",
    "",
  ];
  if (rulings.length > 0) {
    lines.push(row(["", ...rulings.map((r) => nameOf(r.id))]), row(["---", ...rulings.map(() => "---")]));
    for (const { key, name } of SECTIONS.judge) {
      lines.push(row([`**${name}**`, ...rulings.map((r) => cell(r.sections[key] ?? ""))]));
    }
    lines.push(row(["**Model**", ...rulings.map((r) => cell(`${r.model}, prompt v${r.prompt_version}`))]));
  } else {
    lines.push("No judge ruled in this run.");
  }
  lines.push("", "## Arguments");
  for (const advocate of advocates) {
    lines.push("", `### ${nameOf(advocate.id)} (${advocate.side})`, "");
    lines.push(`Model: ${advocate.model}, prompt v${advocate.prompt_version}`);
    for (const { key, name } of SECTIONS.advocate) lines.push("", `**${name}**`, "", advocate.sections[key] ?? "");
  }
  if (failures.length > 0) {
    lines.push("", "## Failures", "");
    for (const failure of failures) lines.push(`- ${nameOf(failure.role_id)}: ${failure.reason}`);
  }
  return `${lines.join("\n")}\n`;
}
