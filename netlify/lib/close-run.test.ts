import { describe, expect, it } from "vitest";
import { planRun } from "./agent-input.ts";
import { closeRun } from "./close-run.ts";
import { USAGE, fakeModel, memoryStore } from "./fixtures.ts";
import { exportProblems, protocolMarkdown } from "./protocol.ts";
import { ROLES } from "./roles.ts";
import { runAgent } from "./run-agent.ts";

async function finished() {
  const memory = memoryStore();
  const runId = await memory.store.createRun(planRun("."));
  let first = true;
  const callModel: typeof fakeModel = async (model, messages) => {
    if (!first) return fakeModel(model, messages);
    first = false;
    return { text: "bad format", usage: USAGE };
  };
  for (const role of ROLES) await runAgent({ root: ".", store: memory.store, callModel }, runId, role.id);
  return { ...memory, runId };
}

describe("closeRun", () => {
  it("builds the protocol and counts the tokens of a repeated attempt in the budget", async () => {
    const { store, runId } = await finished();
    const { protocol, budget } = await closeRun(store, runId);
    expect(protocol).toMatchObject({ run_id: runId, status: "complete", failures: [] });
    expect(protocol.rulings.map((r) => r.verdict)).toEqual(Array(3).fill("NOT JUSTIFIED"));
    expect(budget.calls[0]).toMatchObject({ role_id: "jon-snow", attempts: 2, total_tokens: 300 });
    expect(budget.totals.total_tokens).toBe(8 * 150);
    expect(await store.getRun(runId)).toMatchObject({ status: "complete", protocol, budget });
  });

  it("refuses to close while an agent is still running", async () => {
    const { store, runId, calls } = await finished();
    calls[6]!.status = "running";
    await expect(closeRun(store, runId)).rejects.toThrow(/still running/);
  });

  it("does not change a run that is already complete", async () => {
    const { store, runId } = await finished();
    const first = await closeRun(store, runId);
    expect(await closeRun(store, runId)).toEqual(first);
  });

  it("does not replace a complete run when an older close request finishes last", async () => {
    const { store, runId, calls } = await finished();
    calls[6]!.status = "failed";
    const readCalls = store.getCalls;
    let stored;
    store.getCalls = async (id) => {
      const old = await readCalls(id);
      store.getCalls = readCalls;
      calls[6]!.status = "complete"; // the agent is resumed, and a second request closes the run first
      stored = await closeRun(store, id);
      return old;
    };
    const late = await closeRun(store, runId);
    expect(await store.getRun(runId)).toMatchObject({ status: "complete", protocol: { failures: [] } });
    expect(late).toEqual(stored);
  });

  it("finds that a run was resumed after it was closed, so it is not exported with an old protocol", async () => {
    const { store, runId, calls } = await finished();
    calls[6]!.status = "failed";
    const { protocol, budget } = await closeRun(store, runId);
    expect(exportProblems(protocol, budget, calls)).toEqual([]);

    calls[6]!.status = "running";
    expect(exportProblems(protocol, budget, calls).join()).toMatch(/running/);
    calls[6]!.status = "complete";
    expect(exportProblems(protocol, budget, calls).join()).toMatch(/close the run again/);
    calls[6]!.status = "failed";
    calls[6]!.attempts.push(calls[6]!.attempts[0]!);
    expect(exportProblems(protocol, budget, calls).join()).toMatch(/close the run again/);
  });

  it("writes the 3 rulings side by side in Markdown, with no combined verdict", async () => {
    const { store, runId } = await finished();
    const markdown = protocolMarkdown((await closeRun(store, runId)).protocol);
    expect(markdown).toMatch(/^\| \| Judge A: .+ \| Judge B: .+ \| Judge C: .+ \|$/m);
    expect(markdown).toMatch(/^\| \*\*Verdict\*\* \| NOT JUSTIFIED \| NOT JUSTIFIED \| NOT JUSTIFIED \|$/m);
    expect(markdown).not.toMatch(/majority|overall|unanimous|final verdict/i);
  });
});
