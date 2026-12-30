// Test helpers: example agent outputs and an in-memory store. Used only by tests.

import type { Message } from "./openrouter.ts";
import type { CallRow, RunRow, Store } from "./store.ts";

export const ADVOCATE_OUTPUT = (who: string) => `**1. Position**: ${who} states a position.

**2. Argument**:
1. First point by ${who} (F2).
2. Second point by ${who} (F4, F5).
3. Third point by ${who} (F6).

**3. Strongest point against me**: The other side has a case. ${who} answers it.

**4. Doubt**: One fact is unclear to ${who}.

**5. Closing**: ${who} leaves the verdict to the judges.`;

export const JUDGE_OUTPUT = (who: string, verdict = "NOT JUSTIFIED") => `**Verdict**: ${verdict}

**Main principle**: The principle of ${who}.

**Reasons**:
- First reason of ${who} (F3).
- Second reason of ${who} (F6).

**Strongest objection**: An objection, answered by ${who}.

**Doubt**: The assumption of ${who}.`;

export const USAGE = { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150, cost_usd: 0 };

/** Answers as whichever agent the prompt belongs to. */
export async function fakeModel(_model: string, messages: Message[]) {
  const id = /^id: (.+)$/m.exec(messages[0]!.content)![1]!.trim();
  return { text: id.startsWith("judge-") ? JUDGE_OUTPUT(id) : ADVOCATE_OUTPUT(id), usage: USAGE };
}

export function memoryStore() {
  const runs = new Map<string, RunRow>();
  const calls: CallRow[] = [];
  const store: Store = {
    async createRun(plan) {
      const id = crypto.randomUUID();
      runs.set(id, {
        id, status: "running", started_at: "2026-12-30T10:00:00.000Z", finished_at: null,
        ...plan, protocol: null, budget: null,
      });
      return id;
    },
    getRun: async (id) => runs.get(id) ?? null,
    getCalls: async (id) => structuredClone(calls.filter((c) => c.run_id === id)),
    async claimCall(call) {
      const existing = calls.find((c) => c.run_id === call.run_id && c.role_id === call.role_id);
      if (existing && existing.status !== "failed") return null;
      if (existing) {
        Object.assign(existing, call, { status: "running", failure_reason: null });
        return existing.attempts;
      }
      calls.push({ ...call, status: "running", output: null, failure_reason: null, attempts: [], started_at: new Date().toISOString() });
      return [];
    },
    async saveAttempts(runId, roleId, attempts) {
      calls.find((c) => c.run_id === runId && c.role_id === roleId)!.attempts = structuredClone(attempts);
    },
    async finishCall(runId, roleId, result) {
      Object.assign(calls.find((c) => c.run_id === runId && c.role_id === roleId)!, result);
    },
    async closeRun(id, result) {
      const run = runs.get(id)!;
      if (run.status === "complete") return false;
      Object.assign(run, result);
      return true;
    },
  };
  return { store, runs, calls };
}
