import { describe, expect, it, vi } from "vitest";
import { buildAdvocateInput } from "./agent-input.ts";
import { ModelCallError } from "./openrouter.ts";
import { runAgent } from "./run-agent.ts";
import type { CallResult, NewCall, Store } from "./store.ts";

const RUN = "3f0c1b52-7f43-4c0a-9d0e-0a3f5a3b8c11";
const usage = { prompt_tokens: 10, completion_tokens: 5, total_tokens: 15, cost_usd: 0 };

function setup(runStatus: string | null = "running") {
  const calls: (NewCall & Partial<CallResult>)[] = [];
  const store: Store = {
    getRunStatus: async () => runStatus,
    claimCall: async (call) => {
      if (calls.some((c) => c.run_id === call.run_id && c.role_id === call.role_id)) return false;
      calls.push({ ...call });
      return true;
    },
    finishCall: async (runId, roleId, result) => {
      Object.assign(calls.find((c) => c.run_id === runId && c.role_id === roleId)!, result);
    },
  };
  return { calls, store };
}

describe("runAgent, with the model call mocked", () => {
  it("stores the exact input before the call, then the output and usage", async () => {
    const { calls, store } = setup();
    const callModel = vi.fn(async (_model: string, messages: unknown) => {
      expect(calls[0]?.input).toEqual(messages);
      return { text: "An argument.", usage };
    });
    const result = await runAgent({ root: ".", store, callModel }, RUN, "jon-snow");
    expect(result).toMatchObject({ status: "complete", output: "An argument.", ...usage });
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ role_id: "jon-snow", prompt_version: 1, status: "complete" });
    expect(calls[0]?.input).toEqual(buildAdvocateInput(".", "jon-snow").messages);
  });

  it("records a failed call as failed, with the reason and no output", async () => {
    const { calls, store } = setup();
    const callModel = async () => { throw new ModelCallError("the model is overloaded"); };
    await runAgent({ root: ".", store, callModel }, RUN, "grey-worm");
    expect(calls[0]).toMatchObject({ status: "failed", failure_reason: "the model is overloaded", output: null });
  });

  it("calls each agent once per run, even when asked twice at the same time", async () => {
    const { store } = setup();
    const callModel = vi.fn(async () => ({ text: "An argument.", usage }));
    const deps = { root: ".", store, callModel };
    const results = await Promise.allSettled([runAgent(deps, RUN, "jon-snow"), runAgent(deps, RUN, "jon-snow")]);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(callModel).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["a run that does not exist", null, RUN],
    ["a run that is closed", "complete", RUN],
    ["a run ID that is not a UUID", "running", "x&status=eq.running"],
  ])("makes no model call for %s", async (_name, status, runId) => {
    const { calls, store } = setup(status);
    const callModel = vi.fn(async () => ({ text: "x", usage }));
    await expect(runAgent({ root: ".", store, callModel }, runId, "jon-snow")).rejects.toThrow();
    expect(callModel).not.toHaveBeenCalled();
    expect(calls).toHaveLength(0);
  });
});
