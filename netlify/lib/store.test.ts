import { describe, expect, it, vi } from "vitest";
import { createSupabaseStore, type NewCall } from "./store.ts";

const call: NewCall = {
  run_id: "r", role_id: "jon-snow", model: "a/b:free", prompt_version: 1, charge_sheet_version: "1.0", input: [],
};
/** Answers each request in turn. */
const answers = (...replies: [number, unknown?][]) => {
  const mock = vi.fn<typeof fetch>();
  for (const [status, body] of replies) {
    mock.mockResolvedValueOnce(new Response(body === undefined ? null : JSON.stringify(body), { status }));
  }
  return mock;
};
const store = (fetchMock: typeof fetch) => createSupabaseStore("https://db.example", "key", fetchMock);

describe("Supabase store", () => {
  it("reads a run, and null when there is no such run", async () => {
    expect(await store(answers([200, [{ id: "r" }]])).getRun("r")).toEqual({ id: "r" });
    expect(await store(answers([200, []])).getRun("r")).toBeNull();
  });

  it("claims a new call", async () => {
    expect(await store(answers([201])).claimCall(call)).toEqual([]);
  });

  it("takes over a failed call and keeps its earlier attempts", async () => {
    const mock = answers([409, { code: "23505" }], [200, [{ attempts: [{ outcome: "error" }] }]]);
    expect(await store(mock).claimCall(call)).toEqual([{ outcome: "error" }]);
    expect(decodeURIComponent(String(mock.mock.calls[1]![0]))).toContain("status.eq.failed");
  });

  it("does not take over a call that is complete or running", async () => {
    expect(await store(answers([409, { code: "23505" }], [200, []])).claimCall(call)).toBeNull();
  });

  it("closes a run only while it is not complete, and says whether it did", async () => {
    const mock = answers([200, [{ id: "r" }]], [200, []]);
    const result = { status: "incomplete", finished_at: "", protocol: {}, budget: {} } as never;
    expect(await store(mock).closeRun("r", result)).toBe(true);
    expect(await store(mock).closeRun("r", result)).toBe(false);
    expect(String(mock.mock.calls[0]![0])).toContain("status=neq.complete");
  });

  it("throws when the database refuses, also on a 409 that is not a duplicate", async () => {
    await expect(store(answers([409, { code: "23503" }])).claimCall(call)).rejects.toThrow(/409/);
    await expect(store(answers([401, {}])).getRun("r")).rejects.toThrow(/401/);
  });
});
