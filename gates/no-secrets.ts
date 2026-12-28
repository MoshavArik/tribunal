// Gate no-secrets (spec/protocol.md, section 6).
// Fails when a key pattern appears in the repository or in the built site.
// Returns one line per finding, with the file and line but never the secret itself.

import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export interface ScannedFile {
  path: string;
  content: string;
}

const PATTERNS: { name: string; pattern: RegExp }[] = [
  { name: "OpenRouter or similar API key", pattern: /\bsk-(?:or-v1-)?[A-Za-z0-9]{32,}/ },
  {
    name: "signed token (Supabase key form)",
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  },
  { name: "Supabase secret key", pattern: /\bsb_secret_[A-Za-z0-9_-]{20,}/ },
  {
    name: "environment variable with a value",
    pattern: /^\s*(?:export\s+)?(?:OPENROUTER_API_KEY|SUPABASE_SERVICE_ROLE_KEY|RUN_PASSCODE)[ \t]*=[ \t]*\S/,
  },
];

const MAX_BYTES = 5_000_000;

function walk(dir: string, prefix: string, out: string[]): void {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${prefix}${entry.name}`;
    if (entry.isDirectory()) walk(join(dir, entry.name), `${path}/`, out);
    else if (entry.isFile()) out.push(path);
  }
}

/**
 * Lists what the gate must scan: every file git tracks or would track (so ignored files such as a
 * local .env are left out), plus the built site in dist/, which git ignores but the browser receives.
 */
export function listRepoFiles(root: string): ScannedFile[] {
  const listed = execFileSync("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z"], {
    cwd: root,
    encoding: "utf8",
  });
  const paths = listed.split("\0").filter(Boolean);
  if (existsSync(join(root, "dist"))) walk(join(root, "dist"), "dist/", paths);

  const files: ScannedFile[] = [];
  for (const path of new Set(paths)) {
    const full = join(root, path);
    if (!existsSync(full) || statSync(full).size > MAX_BYTES) continue;
    files.push({ path, content: readFileSync(full, "utf8") });
  }
  return files;
}

export function findSecrets(files: ScannedFile[]): string[] {
  const problems: string[] = [];
  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    lines.forEach((line, index) => {
      for (const { name, pattern } of PATTERNS) {
        if (pattern.test(line)) problems.push(`${file.path}:${index + 1}: ${name}`);
      }
    });
  }
  return problems;
}
