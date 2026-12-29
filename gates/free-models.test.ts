import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkFreeModels } from "./free-models";

const models = (): any => JSON.parse(readFileSync("models.json", "utf8"));

describe("gate free-models", () => {
  it("passes on models.json in the repository", () => {
    expect(checkFreeModels(models())).toEqual([]);
  });

  it("fails when the default is a paid model or still the placeholder", () => {
    expect(checkFreeModels({ ...models(), default: "some/paid-model" })).toHaveLength(1);
    expect(checkFreeModels({ ...models(), default: "REPLACE_WITH_ONE_OPENROUTER_MODEL_ID" })).toHaveLength(1);
    expect(checkFreeModels({ ...models(), default: undefined })).toHaveLength(1);
  });

  it("fails when one role names a paid model", () => {
    const broken = models();
    broken.roles["grey-worm"] = "some/paid-model";
    const problems = checkFreeModels(broken);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("grey-worm");
  });

  it("fails on an ID that can point to a different model tomorrow", () => {
    expect(checkFreeModels({ ...models(), default: "~z-ai/glm-latest:free" })).toHaveLength(1);
    expect(checkFreeModels({ ...models(), default: "openrouter/free" })).toHaveLength(1);
  });
});
