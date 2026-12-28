import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkChargeSheetSync } from "./charge-sheet-sync";

const md = readFileSync("spec/charge-sheet.md", "utf8");
const jsonText = readFileSync("spec/charge-sheet.json", "utf8");
const json = (): any => JSON.parse(jsonText);

describe("gate charge-sheet-sync", () => {
  it("passes on the charge sheet in the repository", () => {
    expect(checkChargeSheetSync(md, json())).toEqual([]);
  });

  it("finds all 8 facts, 6 questions and 5 rules, so an empty parse cannot pass", () => {
    const emptied = json();
    emptied.facts = {};
    emptied.open_questions = {};
    emptied.evidence_rules = {};
    const problems = checkChargeSheetSync(md, emptied);
    expect(problems.filter((p) => /^F\d/.test(p))).toHaveLength(8);
    expect(problems.filter((p) => /^Q\d/.test(p))).toHaveLength(6);
    expect(problems.filter((p) => /^R\d/.test(p))).toHaveLength(5);
  });

  it("fails when a fact is reworded in the JSON copy", () => {
    const broken = json();
    broken.facts.F2 = broken.facts.F2.replace("huge numbers of", "some");
    const problems = checkChargeSheetSync(md, broken);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^F2\b/);
  });

  it("fails when a question is missing from the Markdown copy", () => {
    const broken = md
      .split("\n")
      .filter((line) => !line.startsWith("- **Q3**"))
      .join("\n");
    const problems = checkChargeSheetSync(broken, json());
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^Q3\b/);
  });

  it("fails when a rule is reworded in the Markdown copy", () => {
    const broken = md.replace("Ignore what viewers learned later", "Use what viewers learned later");
    expect(broken).not.toEqual(md);
    const problems = checkChargeSheetSync(broken, json());
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^R1\b/);
  });

  it("fails when the JSON copy has a fact the Markdown copy lacks", () => {
    const broken = json();
    broken.facts.F9 = "Jon had been offered the throne.";
    const problems = checkChargeSheetSync(md, broken);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^F9\b/);
  });

  it("fails when the question of the case differs", () => {
    const broken = json();
    broken.question = "Was Daenerys a good ruler?";
    const problems = checkChargeSheetSync(md, broken);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^question\b/);
  });

  it("fails when the note to the judges or the excluded evidence differs", () => {
    const broken = json();
    broken.note_to_judges = "Decide whether Daenerys was evil.";
    broken.not_allowed = "Nothing.";
    const problems = checkChargeSheetSync(md, broken);
    expect(problems.map((p) => p.split(":")[0]).sort()).toEqual(["not_allowed", "note_to_judges"]);
  });

  it("fails when the versions differ", () => {
    const broken = json();
    broken.version = "1.1";
    const problems = checkChargeSheetSync(md, broken);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^version\b/);
  });
});
