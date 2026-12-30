import { describe, expect, it } from "vitest";
import { ADVOCATE_OUTPUT, JUDGE_OUTPUT } from "./fixtures.ts";
import { checkOutput, citedFacts, parseSections } from "./output.ts";

const advocate = ADVOCATE_OUTPUT("Jon");
const judge = JUDGE_OUTPUT("A");

describe("reading an agent's output", () => {
  it("accepts a complete advocate and a complete judge output", () => {
    expect(checkOutput("advocate", advocate)).toEqual([]);
    expect(checkOutput("judge", judge)).toEqual([]);
    expect(parseSections("judge", judge).sections).toMatchObject({
      verdict: "NOT JUSTIFIED",
      main_principle: "The principle of A.",
    });
  });

  it.each([
    ["1. **Position**: x"], ["**1. Position**: x"], ["## Position\nx"], ["## 1. Position\n\nx"],
    ["**Position:** x"], ["Position: x"], ["**Position**  \nx"],
    ["**1.** **Position**: x"], ["**1. Position (my side)**: x"],
  ])("reads the heading form %j", (heading) => {
    const text = advocate.replace("**1. Position**: Jon states a position.", heading);
    expect(parseSections("advocate", text).sections.position).toBe("x");
  });

  it("does not take a sentence that starts with a heading word for a heading", () => {
    const text = advocate.replace("One fact is unclear to Jon.", "One fact.\nPosition matters here.\nDoubt remains.");
    expect(parseSections("advocate", text).sections.doubt).toBe("One fact.\nPosition matters here.\nDoubt remains.");
  });

  it.each([
    ["a missing section", "advocate", advocate.replace("**4. Doubt**: ", ""), /Doubt/],
    ["an empty section", "advocate", advocate.replace("One fact is unclear to Jon.", ""), /Doubt/],
    ["a closing over 120 words", "advocate", advocate + " word".repeat(120), /120 words/],
    ["two points instead of three", "advocate", advocate.replace("3. Third point by Jon (F6).\n", ""), /3 points/],
    ["a point without a fact ID", "advocate", advocate.replace(" (F2)", ""), /point 1/],
    ["a fact ID that does not exist", "advocate", advocate.replace("(F2)", "(F2, F9)"), /F9/],
    ["one reason instead of two", "judge", judge.replace("- Second reason of A (F6).\n", ""), /2 reasons/],
    ["a reason without a fact ID", "judge", judge.replace(" (F6)", ""), /reason 2/],
    ["an invented verdict", "judge", JUDGE_OUTPUT("A", "PARTLY JUSTIFIED"), /verdict/i],
    ["a verdict with a comment", "judge", JUDGE_OUTPUT("A", "JUSTIFIED, but only just"), /verdict/i],
  ] as const)("reports %s", (_name, kind, text, reason) => {
    const problems = checkOutput(kind, text);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(reason);
  });

  it("counts reasons written one per line, without numbers or bullets (seen in run 97e72a1b)", () => {
    const lines = "(F2, F3) She kept attacking after the surrender.  \n(F5, F6) He had asked for mercy and was refused.";
    const text = judge.replace(/- First reason[^]*?\(F6\)\.\n/, `${lines}\n`);
    expect(text).toContain(lines);
    expect(checkOutput("judge", text)).toEqual([]);
  });

  it.each([
    ["bold labels", "**Point 1**: a (F2)\nmore\n**Point 2**: b (F3)\nmore\n**Point 3**: c (F4)"],
    ["a nested numbered list", "1. a (F2)\n   1. sub\n   2. sub\n2. b (F3)\n3. c (F4)"],
    ["a fully indented list, whose first line was trimmed (seen in run 97e72a1b)", "1. a (F2)\n   2. b (F3)\n   3. c (F4)"],
    ["a nested bullet list", "- a (F2)\n  - sub\n  - sub\n- b (F3)\n- c (F4)"],
    ["numbers nested in bullets", "- a (F2)\n  1. sub\n  2. sub\n- b (F3)\n- c (F4)"],
  ])("counts 3 points written with %s", (_name, points) => {
    const text = advocate.replace(/1\. First point[^]*?\(F6\)\./, points);
    expect(text).toContain(points);
    expect(checkOutput("advocate", text)).toEqual([]);
  });

  it.each(["- only reason (F3)\n\nsame reason continued (F3)", "1. only reason (F3)\nsame reason continued (F3)"])(
    "counts a single list item with a continuation as one reason: %j", (reasons) => {
      const text = judge.replace(/- First reason[^]*?\(F6\)\./, reasons);
      expect(text).toContain(reasons);
      expect(checkOutput("judge", text)).toEqual(["the ruling has fewer than 2 reasons"]);
    },
  );

  it("reports a draft ruling followed by a final one, instead of recording the draft", () => {
    const problems = checkOutput("judge", `${JUDGE_OUTPUT("A", "JUSTIFIED")}\n\n${JUDGE_OUTPUT("A", "NOT JUSTIFIED")}`);
    expect(problems.join()).toMatch(/"Verdict" appears 2 times/);
  });

  it("keeps to the exact verdict of CS-3: a full stop or other capitals are asked for again", () => {
    for (const written of ["NOT JUSTIFIED.", "Not justified"]) {
      expect(checkOutput("judge", JUDGE_OUTPUT("A", written)), written).toHaveLength(1);
    }
  });

  it("reads a verdict in bold or code marks", () => {
    for (const mark of ["`JUSTIFIED`", "**JUSTIFIED**"]) {
      expect(parseSections("judge", JUDGE_OUTPUT("A", mark)).sections.verdict).toBe("JUSTIFIED");
    }
  });

  it("lists the cited facts once each, in order", () => {
    expect(citedFacts("(F6, F2) and F2 again")).toEqual(["F2", "F6"]);
  });

  it("counts every fact of a range such as F1–F5 or F2-F4", () => {
    expect(citedFacts("(F1–F5, and the principle)")).toEqual(["F1", "F2", "F3", "F4", "F5"]);
    expect(citedFacts("F2-F4 show this, and F6 to F7 do not count as a range")).toEqual(["F2", "F3", "F4", "F6", "F7"]);
  });

  it("reports a range that runs past the last fact", () => {
    const problems = checkOutput("advocate", advocate.replace("(F6)", "(F6–F9)"));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/F9/);
  });
});
