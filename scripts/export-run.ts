// Writes the files of a closed run from Supabase to runs/<run-id>/, ready to commit.
// Usage: npm run export-run -- <run-id>

import { mkdirSync, writeFileSync } from "node:fs";
import { storeFromEnv } from "../netlify/lib/http.ts";
import { exportProblems, protocolMarkdown } from "../netlify/lib/protocol.ts";
import { ROLES } from "../netlify/lib/roles.ts";
import { requireRunId } from "../netlify/lib/run-agent.ts";

const runId = process.argv[2] ?? "";
requireRunId(runId);
const store = storeFromEnv();
const run = await store.getRun(runId);
if (!run?.protocol || !run.budget) throw new Error(`run ${runId} does not exist or is not closed`);

const stored = await store.getCalls(runId);
const problems = exportProblems(run.protocol, run.budget, stored);
if (problems.length > 0) throw new Error(`run ${runId} is not exported: ${problems.join("; ")}`);

const calls = stored
  .sort((a, b) => ROLES.findIndex((r) => r.id === a.role_id) - ROLES.findIndex((r) => r.id === b.role_id))
  .map(({ role_id, status, model, prompt_version, charge_sheet_version, input, output, failure_reason, attempts }) => ({
    role_id, status, model, prompt_version, charge_sheet_version, input, output, failure_reason, attempts,
  }));

const folder = `runs/${runId}`;
mkdirSync(folder, { recursive: true });
const write = (name: string, content: string) => writeFileSync(`${folder}/${name}`, content);
write("protocol.json", `${JSON.stringify(run.protocol, null, 2)}\n`);
write("protocol.md", protocolMarkdown(run.protocol));
write("budget.json", `${JSON.stringify(run.budget, null, 2)}\n`);
write("calls.json", `${JSON.stringify(calls, null, 2)}\n`);
console.log(`Wrote ${folder} (${run.protocol.status}). Run npm test, then commit it.`);
