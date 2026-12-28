// Gate prompts-versioned (spec/protocol.md, section 6).
// Fails when there are not exactly 7 role IDs, when a prompt file lacks a version,
// or when models.json names an unknown role.
// Returns one line per problem; an empty list means the gate passes.

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export interface PromptFile {
  /** Path below prompts/, with forward slashes: "advocates/jon-snow.v1.md". */
  path: string;
  content: string;
}

const FOLDER_ROLE: Record<string, string> = { advocates: "advocate", judges: "judge" };
const EXPECTED_COUNT: Record<string, number> = { advocate: 4, judge: 3 };

/** Reads every Markdown file in prompts/advocates and prompts/judges. */
export function loadPromptFiles(promptsDir: string): PromptFile[] {
  const files: PromptFile[] = [];
  for (const folder of Object.keys(FOLDER_ROLE)) {
    for (const name of readdirSync(join(promptsDir, folder)).sort()) {
      if (!name.endsWith(".md")) continue;
      files.push({ path: `${folder}/${name}`, content: readFileSync(join(promptsDir, folder, name), "utf8") });
    }
  }
  return files;
}

function readHeader(content: string): Map<string, string> {
  const header = new Map<string, string>();
  const block = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (!block?.[1]) return header;
  for (const line of block[1].split(/\r?\n/)) {
    const pair = /^([A-Za-z_]+):\s*(.*)$/.exec(line);
    if (pair?.[1]) header.set(pair[1], (pair[2] ?? "").trim());
  }
  return header;
}

export function checkPromptsVersioned(files: PromptFile[], models: unknown): string[] {
  const problems: string[] = [];
  const idsByRole: Record<string, Set<string>> = { advocate: new Set(), judge: new Set() };

  for (const file of files) {
    const [folder = "", name = ""] = file.path.split("/");
    const role = FOLDER_ROLE[folder];
    if (!role) {
      problems.push(`${file.path}: is not in prompts/advocates or prompts/judges`);
      continue;
    }

    const parsed = /^(.+)\.v(\d+)\.md$/.exec(name);
    if (!parsed?.[1] || !parsed[2]) {
      problems.push(`${file.path}: file name is not <id>.v<N>.md`);
      continue;
    }
    const id = parsed[1];
    const fileVersion = parsed[2];
    idsByRole[role]?.add(id);

    const header = readHeader(file.content);
    const headerVersion = header.get("version");
    if (!headerVersion) {
      problems.push(`${file.path}: header lacks a version`);
    } else if (headerVersion !== fileVersion) {
      problems.push(`${file.path}: header says version ${headerVersion}, file name says v${fileVersion}`);
    }
    if (header.get("id") !== id) {
      problems.push(`${file.path}: header id is "${header.get("id") ?? ""}", file name says "${id}"`);
    }
    if (header.get("role") !== role) {
      problems.push(`${file.path}: header role is "${header.get("role") ?? ""}", folder says "${role}"`);
    }
  }

  const allIds = new Set([...(idsByRole.advocate ?? []), ...(idsByRole.judge ?? [])]);
  if (allIds.size !== 7) {
    problems.push(`expected exactly 7 role IDs, found ${allIds.size}: ${[...allIds].sort().join(", ")}`);
  } else {
    for (const [role, expected] of Object.entries(EXPECTED_COUNT)) {
      const count = idsByRole[role]?.size ?? 0;
      if (count !== expected) problems.push(`expected ${expected} ${role} IDs, found ${count}`);
    }
  }

  const roles =
    models !== null && typeof models === "object" ? (models as { roles?: unknown }).roles : undefined;
  if (roles === null || typeof roles !== "object") {
    problems.push(`models.json: has no "roles" object`);
  } else {
    for (const roleId of Object.keys(roles)) {
      if (!allIds.has(roleId)) problems.push(`models.json: names an unknown role "${roleId}"`);
    }
  }

  return problems;
}
