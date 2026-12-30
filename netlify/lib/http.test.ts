import { afterEach, describe, expect, it, vi } from "vitest";
import { hasPasscode } from "./http.ts";

const request = (passcode?: string) =>
  new Request("https://x.example/", { method: "POST", headers: passcode ? { "x-run-passcode": passcode } : {} });

describe("run passcode", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("lets in only the right passcode", () => {
    vi.stubEnv("RUN_PASSCODE", "open sesame");
    expect(hasPasscode(request("open sesame"))).toBe(true);
    expect(hasPasscode(request("open"))).toBe(false);
    expect(hasPasscode(request())).toBe(false);
  });

  it("lets nobody in when no passcode is configured", () => {
    vi.stubEnv("RUN_PASSCODE", "");
    expect(() => hasPasscode(request())).toThrow(/RUN_PASSCODE/);
  });
});
