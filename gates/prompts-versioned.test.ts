import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkPromptsVersioned, loadPromptFiles, type PromptFile } from "./prompts-versioned";

const files = (): PromptFile[] => loadPromptFiles("prompts");
const models = (): any => JSON.parse(readFileSync("models.json", "utf8"));

describe("gate prompts-versioned", () => {
  it("passes on the prompts and models.json in the repository", () => {
    expect(files()).toHaveLength(7);
    expect(checkPromptsVersioned(files(), models())).toEqual([]);
  });

  it("fails when a role is missing, so there are not exactly 7 role IDs", () => {
    const broken = files().filter((f) => !f.path.includes("grey-worm"));
    const problems = checkPromptsVersioned(broken, models());
    expect(problems.some((p) => p.includes("7 role IDs"))).toBe(true);
  });

  it("fails when an eighth role appears", () => {
    const extra: PromptFile = {
      path: "judges/judge-d-virtue.v1.md",
      content: "---\nrole: judge\nid: judge-d-virtue\nversion: 1\n---\n\n# Judge D\n",
    };
    const problems = checkPromptsVersioned([...files(), extra], models());
    expect(problems.some((p) => p.includes("7 role IDs"))).toBe(true);
  });

  it("fails when a prompt file lacks a version in its header", () => {
    const broken = files().map((f) =>
      f.path.includes("jon-snow") ? { ...f, content: f.content.replace(/^version:.*\r?\n/m, "") } : f,
    );
    const problems = checkPromptsVersioned(broken, models());
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("jon-snow");
    expect(problems[0]).toContain("version");
  });

  it("fails when a file name has no version number", () => {
    const broken = files().map((f) =>
      f.path.includes("tyrion") ? { ...f, path: "advocates/tyrion-lannister.md" } : f,
    );
    const problems = checkPromptsVersioned(broken, models());
    expect(problems.some((p) => p.includes("tyrion-lannister.md"))).toBe(true);
  });

  it("fails when the header version disagrees with the file name", () => {
    const broken = files().map((f) =>
      f.path.includes("judge-a") ? { ...f, content: f.content.replace(/^version:.*$/m, "version: 2") } : f,
    );
    const problems = checkPromptsVersioned(broken, models());
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("judge-a-duty-and-right");
  });

  it("fails when the header id disagrees with the file name", () => {
    const broken = files().map((f) =>
      f.path.includes("judge-b") ? { ...f, content: f.content.replace(/^id:.*$/m, "id: judge-x") } : f,
    );
    const problems = checkPromptsVersioned(broken, models());
    expect(problems.some((p) => p.includes("judge-b-harm-and-liberty") && p.includes("id"))).toBe(true);
  });

  it("fails when models.json names an unknown role", () => {
    const broken = models();
    broken.roles["judge-d-virtue"] = "some/model";
    const problems = checkPromptsVersioned(files(), broken);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain("judge-d-virtue");
  });

  it("accepts a second version of a prompt next to the first", () => {
    const v2 = files()
      .filter((f) => f.path.includes("jon-snow"))
      .map((f) => ({
        path: f.path.replace(".v1.md", ".v2.md"),
        content: f.content.replace(/^version:.*$/m, "version: 2"),
      }));
    expect(v2).toHaveLength(1);
    expect(checkPromptsVersioned([...files(), ...v2], models())).toEqual([]);
  });
});
