import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildAdvocateInput } from "./agent-input.ts";

const sheet = readFileSync("spec/charge-sheet.json", "utf8");

describe("buildAdvocateInput", () => {
  it("sends exactly the prompt file and the charge sheet, word for word", () => {
    const input = buildAdvocateInput(".", "jon-snow");
    expect(input.messages).toEqual([
      { role: "system", content: readFileSync("prompts/advocates/jon-snow.v1.md", "utf8") },
      { role: "user", content: sheet },
    ]);
    expect(input.promptVersion).toBe(1);
    expect(input.chargeSheetVersion).toBe("1.0");
    expect(input.model).toBe(JSON.parse(readFileSync("models.json", "utf8")).default);
  });

  it("refuses an unknown role, including one that tries to reach another file", () => {
    expect(() => buildAdvocateInput(".", "arya-stark")).toThrow(/unknown role/);
    expect(() => buildAdvocateInput(".", "../judges/judge-a-duty-and-right")).toThrow(/unknown role/);
    expect(() => buildAdvocateInput(".", "constructor")).toThrow(/unknown role/);
  });

  it("refuses a judge, because a judge needs the 4 stored arguments", () => {
    expect(() => buildAdvocateInput(".", "judge-a-duty-and-right")).toThrow(/not an advocate/);
  });
});
