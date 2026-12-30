// Closes a run: builds the protocol and the budget from the stored calls and stores them with the run.

import { buildBudget, buildProtocol, isRunning, type Budget, type Protocol } from "./protocol.ts";
import { RunError, requireRunId } from "./run-agent.ts";
import type { Store } from "./store.ts";

export async function closeRun(store: Store, runId: string): Promise<{ protocol: Protocol; budget: Budget }> {
  requireRunId(runId);
  const run = await store.getRun(runId);
  if (!run) throw new RunError(`there is no run ${runId}`);
  if (run.status === "complete" && run.protocol && run.budget) {
    return { protocol: run.protocol, budget: run.budget };
  }

  const calls = await store.getCalls(runId);
  const running = calls.filter((call) => isRunning(call, Date.now())).map((call) => call.role_id);
  if (running.length > 0) throw new RunError(`still running: ${running.join(", ")}`);

  const finishedAt = new Date().toISOString();
  const protocol = buildProtocol(run, calls, finishedAt);
  const budget = buildBudget(runId, calls);
  if (await store.closeRun(runId, { status: protocol.status, finished_at: finishedAt, protocol, budget })) {
    return { protocol, budget };
  }
  // Another request completed the run in the meantime: its result stands.
  const stored = await store.getRun(runId);
  if (!stored?.protocol || !stored.budget) throw new Error(`run ${runId} was not closed`);
  return { protocol: stored.protocol, budget: stored.budget };
}
