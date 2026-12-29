import { describe, expect, it, vi } from "vitest";
import { createSupabaseStore, type NewCall } from "./store.ts";

const call: NewCall = {
  run_id: "r", role_id: "jon-snow", model: "a/b:free", prompt_version: 1, charge_sheet_version: "1.0", input: [],
};
const answer = (status: number, body: unknown = null) =>
  vi.fn<typeof fetch>(async () => new Response(body === null ? null : JSON.stringify(body), { status }));
const store = (fetchMock: typeof fetch) => createSupabaseStore("https://db.example", "key", fetchMock);

describe("Supabase store", () => {
  it("reads a run's status, and null when there is no such run", async () => {
    expect(await store(answer(200, [{ status: "running" }])).getRunStatus("r")).toBe("running");
    expect(await store(answer(200, [])).getRunStatus("r")).toBeNull();
  });

  it("claims a call once: a conflict means it was already claimed", async () => {
    expect(await store(answer(201)).claimCall(call)).toBe(true);
    expect(await store(answer(409, { code: "23505" })).claimCall(call)).toBe(false);
  });

  it("does not mistake a missing run (also a 409) for an already claimed call", async () => {
    await expect(store(answer(409, { code: "23503" })).claimCall(call)).rejects.toThrow(/409/);
  });

  it("throws when the database refuses", async () => {
    await expect(store(answer(401, {})).getRunStatus("r")).rejects.toThrow(/401/);
  });
});
