// Builds the inputs of all calls on the server, from files and stored arguments (ISO-1 to ISO-3, CS-1).

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Message } from "./openrouter.ts";
import { ADVOCATES, ROLES, type Kind } from "./roles.ts";

export interface RunPlan {
  case_id: string;
  charge_sheet_version: string;
  /** Fixed when the run opens, so a resumed run keeps its models and prompts. */
  roles: Record<string, { model: string; prompt_version: number }>;
}

const readSheet = (root: string) => readFileSync(join(root, "spec", "charge-sheet.json"), "utf8");
const promptFolder = (root: string, kind: Kind) => join(root, "prompts", `${kind}s`);

export function chargeSheetVersion(root: string): string {
  return (JSON.parse(readSheet(root)) as { version: string }).version;
}

export function planRun(root: string): RunPlan {
  const models = JSON.parse(readFileSync(join(root, "models.json"), "utf8")) as {
    default: string;
    roles: Record<string, string | null>;
  };
  const roles: RunPlan["roles"] = {};
  for (const { id, kind } of ROLES) {
    const versions = readdirSync(promptFolder(root, kind))
      .map((name) => /^(.+)\.v(\d+)\.md$/.exec(name))
      .filter((match) => match?.[1] === id)
      .map((match) => Number(match![2]));
    if (versions.length === 0) throw new Error(`no prompt file for "${id}"`);
    roles[id] = { model: models.roles[id] ?? models.default, prompt_version: Math.max(...versions) };
  }
  const sheet = JSON.parse(readSheet(root)) as { case_id: string; version: string };
  return { case_id: sheet.case_id, charge_sheet_version: sheet.version, roles };
}

export function readPrompt(root: string, kind: Kind, roleId: string, version: number): string {
  return readFileSync(join(promptFolder(root, kind), `${roleId}.v${version}.md`), "utf8");
}

export function buildAdvocateInput(root: string, roleId: string, promptVersion: number): Message[] {
  return [
    { role: "system", content: readPrompt(root, "advocate", roleId, promptVersion) },
    { role: "user", content: readSheet(root) },
  ];
}

/** The only lines a judge's input holds besides its prompt, the charge sheet and the 4 arguments. */
export const ARGUMENTS_TITLE = "# Arguments of the 4 advocates";
export const argumentHeading = (advocate: (typeof ADVOCATES)[number]) => `## ${advocate.name} (${advocate.side})`;

export function buildJudgeInput(
  root: string,
  roleId: string,
  promptVersion: number,
  advocateOutputs: Record<string, string>,
): Message[] {
  const parts = ADVOCATES.map((advocate) => {
    const output = advocateOutputs[advocate.id];
    if (!output) throw new Error(`the argument of ${advocate.id} is missing, so no judge can start`);
    return `${argumentHeading(advocate)}\n\n${output}`;
  });
  return [
    { role: "system", content: readPrompt(root, "judge", roleId, promptVersion) },
    { role: "user", content: readSheet(root) },
    { role: "user", content: [ARGUMENTS_TITLE, ...parts].join("\n\n") },
  ];
}
