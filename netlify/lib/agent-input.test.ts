import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAdvocateInput, buildJudgeInput, planRun } from "./agent-input.ts";
import { ADVOCATES, ROLES } from "./roles.ts";

const sheet = readFileSync("spec/charge-sheet.json", "utf8");
const outputs = Object.fromEntries(ADVOCATES.map((a) => [a.id, `Argument of ${a.id}`]));

describe("planRun", () => {
  it("fixes the case, the charge sheet version, and the model and prompt version of all 7 roles", () => {
    const plan = planRun(".");
    expect(plan).toMatchObject({ case_id: "TRB-JS-001", charge_sheet_version: "1.0" });
    expect(Object.keys(plan.roles)).toEqual(ROLES.map((r) => r.id));
    for (const role of Object.values(plan.roles)) {
      expect(role.model).toMatch(/:free$/);
      expect(role.prompt_version).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("building inputs", () => {
  it("gives an advocate exactly its prompt and the charge sheet, word for word", () => {
    expect(buildAdvocateInput(".", "jon-snow", 1)).toEqual([
      { role: "system", content: readFileSync("prompts/advocates/jon-snow.v1.md", "utf8") },
      { role: "user", content: sheet },
    ]);
  });

  it("gives a judge its prompt, the charge sheet and the 4 arguments in the fixed order", () => {
    const input = buildJudgeInput(".", "judge-b-harm-and-liberty", 1, outputs);
    expect(input[0]!.content).toBe(readFileSync("prompts/judges/judge-b-harm-and-liberty.v1.md", "utf8"));
    expect(input[1]!.content).toBe(sheet);
    const positions = ["jon-snow", "tyrion-lannister", "daenerys-targaryen", "grey-worm"].map((id) =>
      input[2]!.content.indexOf(`Argument of ${id}`),
    );
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("refuses to build a judge input while an argument is missing", () => {
    const { "grey-worm": _missing, ...three } = outputs;
    expect(() => buildJudgeInput(".", "judge-b-harm-and-liberty", 1, three)).toThrow(/grey-worm/);
  });
});
