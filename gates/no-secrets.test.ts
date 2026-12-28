import { describe, expect, it } from "vitest";
import { findSecrets, listRepoFiles, type ScannedFile } from "./no-secrets";

// The fake keys are assembled at run time, so this file itself holds no key pattern.
const fakeOpenRouterKey = ["sk", "or", "v1", "0123456789abcdef".repeat(4)].join("-");
const jwtPart = (seed: string) => "eyJ" + seed.repeat(12);
const fakeSupabaseJwt = [jwtPart("abc"), jwtPart("def"), "sig".repeat(14)].join(".");
const fakeSupabaseSecret = "sb_" + "secret_" + "A1b2C3d4".repeat(4);

const file = (content: string, path = "netlify/functions/example.ts"): ScannedFile => ({ path, content });

describe("gate no-secrets", () => {
  it("passes on the files of the repository", () => {
    const files = listRepoFiles(".");
    expect(files.length).toBeGreaterThan(10);
    expect(files.some((f) => f.path === ".env.example")).toBe(true);
    expect(findSecrets(files)).toEqual([]);
  });

  it("passes on text that only names the variables", () => {
    const text = "const key = process.env.OPENROUTER_API_KEY;\nOPENROUTER_API_KEY=\nRUN_PASSCODE=\n";
    expect(findSecrets([file(text)])).toEqual([]);
  });

  it("fails on an OpenRouter key", () => {
    const problems = findSecrets([file(`const key = "${fakeOpenRouterKey}";`)]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("netlify/functions/example.ts:1");
  });

  it("fails on a Supabase service key in token form", () => {
    const problems = findSecrets([file(`line one\nconst k = "${fakeSupabaseJwt}";`, "dist/app.js")]);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("dist/app.js:2");
  });

  it("fails on a Supabase secret key in the newer form", () => {
    expect(findSecrets([file(`key: ${fakeSupabaseSecret}`)])).toHaveLength(1);
  });

  it("fails on an environment line that carries a value", () => {
    for (const name of ["OPENROUTER_API_KEY", "SUPABASE_SERVICE_ROLE_KEY", "RUN_PASSCODE"]) {
      const problems = findSecrets([file(`${name}=hunter2\n`, ".env.example")]);
      expect(problems, name).toHaveLength(1);
    }
  });

  it("never repeats the secret in its report", () => {
    const problems = findSecrets([file(`const key = "${fakeOpenRouterKey}";`)]);
    expect(problems.join("\n")).not.toContain(fakeOpenRouterKey);
  });
});
