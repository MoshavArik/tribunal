import { describe, expect, it, vi } from "vitest";
import { planRun } from "./agent-input.ts";
import { ADVOCATE_OUTPUT, USAGE, fakeModel, memoryStore } from "./fixtures.ts";
import { ModelCallError } from "./openrouter.ts";
import { ADVOCATES } from "./roles.ts";
import { runAgent } from "./run-agent.ts";

async function setup() {
  const memory = memoryStore();
  const runId = await memory.store.createRun(planRun("."));
  return { ...memory, runId, deps: { root: ".", store: memory.store, callModel: vi.fn(fakeModel) } };
}

describe("runAgent, with the model call mocked", () => {
  it("stores the exact input before the call, then the output and usage", async () => {
    const { calls, deps, runId } = await setup();
    deps.callModel.mockImplementation(async (model, messages) => {
      expect(calls[0]?.input).toEqual(messages);
      return fakeModel(model, messages);
    });
    await runAgent(deps, runId, "jon-snow");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ role_id: "jon-snow", status: "complete", output: ADVOCATE_OUTPUT("jon-snow") });
    expect(calls[0]?.attempts).toMatchObject([{ outcome: "accepted", ...USAGE }]);
  });

  it("asks once more after a bad format, and keeps the rejected answer and its tokens", async () => {
    const { calls, deps, runId } = await setup();
    deps.callModel.mockResolvedValueOnce({ text: "No sections here.", usage: USAGE });
    await runAgent(deps, runId, "jon-snow");
    expect(calls[0]?.status).toBe("complete");
    expect(calls[0]?.attempts).toMatchObject([
      { outcome: "rejected", output: "No sections here.", ...USAGE },
      { outcome: "accepted", ...USAGE },
    ]);
  });

  it("stores a rejected answer before the second try, so it survives when the function dies", async () => {
    const { calls, deps, runId } = await setup();
    deps.callModel.mockResolvedValueOnce({ text: "No sections here.", usage: USAGE });
    deps.callModel.mockImplementationOnce(async (model, messages) => {
      expect(calls[0]?.attempts).toMatchObject([{ outcome: "rejected", output: "No sections here.", ...USAGE }]);
      return fakeModel(model, messages);
    });
    await runAgent(deps, runId, "jon-snow");
    expect(calls[0]?.attempts.map((a) => a.outcome)).toEqual(["rejected", "accepted"]);
  });

  it("tries again when the database fails while storing a finished answer", async () => {
    const { calls, deps, runId } = await setup();
    const finishCall = vi.spyOn(deps.store, "finishCall").mockRejectedValueOnce(new Error("database: 503"));
    await runAgent({ ...deps, retryDelaysMs: [0, 0] }, runId, "jon-snow");
    expect(finishCall).toHaveBeenCalledTimes(2);
    expect(deps.callModel).toHaveBeenCalledTimes(1);
    expect(calls[0]).toMatchObject({ status: "complete", output: ADVOCATE_OUTPUT("jon-snow") });
  });

  it("reports the error when the database keeps failing", async () => {
    const { deps, runId } = await setup();
    const finishCall = vi.spyOn(deps.store, "finishCall").mockRejectedValue(new Error("database: 503"));
    await expect(runAgent({ ...deps, retryDelaysMs: [0, 0] }, runId, "jon-snow")).rejects.toThrow(/503/);
    expect(finishCall).toHaveBeenCalledTimes(3);
  });

  it("fails after two bad formats, with the reason and no output", async () => {
    const { calls, deps, runId } = await setup();
    deps.callModel.mockResolvedValue({ text: "No sections here.", usage: USAGE });
    await runAgent(deps, runId, "jon-snow");
    expect(deps.callModel).toHaveBeenCalledTimes(2);
    expect(calls[0]).toMatchObject({ status: "failed", output: null });
    expect(calls[0]?.failure_reason).toMatch(/format/);
  });

  it("records a judge who writes 3 paragraphs but no ruling as failed, and stores no verdict", async () => {
    const { calls, deps, runId } = await setup();
    for (const a of ADVOCATES) await runAgent(deps, runId, a.id);
    deps.callModel.mockResolvedValue({ text: "It is a hard case.\n\nBoth sides argue well.\n\nI cannot say.", usage: USAGE });
    await runAgent(deps, runId, "judge-a-duty-and-right");
    const judge = calls.find((c) => c.role_id === "judge-a-duty-and-right");
    expect(judge).toMatchObject({ status: "failed", output: null });
    expect(judge?.failure_reason).toMatch(/Verdict/);
  });

  it("does not ask again when the provider fails, and a later resume calls the agent again", async () => {
    const { calls, deps, runId } = await setup();
    deps.callModel.mockRejectedValueOnce(new ModelCallError("the model is overloaded"));
    await runAgent(deps, runId, "grey-worm");
    expect(deps.callModel).toHaveBeenCalledTimes(1);
    expect(calls[0]).toMatchObject({ status: "failed", failure_reason: "the model is overloaded" });
    await runAgent(deps, runId, "grey-worm");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({ status: "complete", failure_reason: null });
    expect(calls[0]?.attempts.map((a) => a.outcome)).toEqual(["error", "accepted"]);
  });

  it("calls each agent once, even when asked twice at the same time", async () => {
    const { deps, runId } = await setup();
    const results = await Promise.allSettled([runAgent(deps, runId, "jon-snow"), runAgent(deps, runId, "jon-snow")]);
    expect(results.filter((r) => r.status === "rejected")).toHaveLength(1);
    expect(deps.callModel).toHaveBeenCalledTimes(1);
  });

  it("does not start a judge until all 4 arguments are stored", async () => {
    const { deps, runId } = await setup();
    for (const a of ADVOCATES.slice(0, 3)) await runAgent(deps, runId, a.id);
    deps.callModel.mockClear();
    await expect(runAgent(deps, runId, "judge-a-duty-and-right")).rejects.toThrow(/grey-worm/);
    expect(deps.callModel).not.toHaveBeenCalled();
  });

  it("makes no model call for an unknown run, a closed run, a bad run ID or an unknown role", async () => {
    const { deps, runId, runs } = await setup();
    await expect(runAgent(deps, crypto.randomUUID(), "jon-snow")).rejects.toThrow(/no run/);
    await expect(runAgent(deps, "x&status=eq.running", "jon-snow")).rejects.toThrow(/not valid/);
    for (const role of ["arya-stark", "constructor", "../judges/judge-a-duty-and-right"]) {
      await expect(runAgent(deps, runId, role)).rejects.toThrow(/unknown role/);
    }
    runs.get(runId)!.status = "complete";
    await expect(runAgent(deps, runId, "jon-snow")).rejects.toThrow(/closed/);
    expect(deps.callModel).not.toHaveBeenCalled();
  });
});
