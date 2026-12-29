// Builds the input of an advocate call from files on the server (ISO-1, ISO-3, CS-1).

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Message } from "./openrouter.ts";

export interface AgentInput {
  model: string;
  promptVersion: number;
  chargeSheetVersion: string;
  messages: Message[];
}

/** Finds the newest version of a prompt: the highest N among <roleId>.v<N>.md. */
function newestPrompt(folder: string, roleId: string): { version: number; path: string } | null {
  let newest: { version: number; path: string } | null = null;
  for (const name of readdirSync(folder)) {
    const parsed = /^(.+)\.v(\d+)\.md$/.exec(name);
    if (parsed?.[1] !== roleId) continue;
    const version = Number(parsed[2]);
    if (!newest || version > newest.version) newest = { version, path: join(folder, name) };
  }
  return newest;
}

export function buildAdvocateInput(root: string, roleId: string): AgentInput {
  const models = JSON.parse(readFileSync(join(root, "models.json"), "utf8")) as {
    default: string;
    roles: Record<string, string | null>;
  };
  if (!Object.hasOwn(models.roles, roleId)) throw new Error(`unknown role "${roleId}"`);

  const prompt = newestPrompt(join(root, "prompts", "advocates"), roleId);
  if (!prompt) throw new Error(`role "${roleId}" is not an advocate`);

  const chargeSheet = readFileSync(join(root, "spec", "charge-sheet.json"), "utf8");
  return {
    model: models.roles[roleId] ?? models.default,
    promptVersion: prompt.version,
    chargeSheetVersion: (JSON.parse(chargeSheet) as { version: string }).version,
    messages: [
      { role: "system", content: readFileSync(prompt.path, "utf8") },
      { role: "user", content: chargeSheet },
    ],
  };
}
