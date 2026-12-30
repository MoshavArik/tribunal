// Reads an agent's text into its 5 sections and checks it (spec/protocol.md, section 4; CS-3, CS-4).

import type { Kind } from "./roles.ts";

export type Sections = Record<string, string>;

interface Section {
  key: string;
  name: string;
  /** Matches the heading when a model varies its wording. */
  pattern?: string;
}

export const SECTIONS: Record<Kind, Section[]> = {
  advocate: [
    { key: "position", name: "Position" },
    { key: "argument", name: "Argument" },
    // Models speaking as the advocate also write "against me" or "against Jon".
    { key: "strongest_point_against", name: "Strongest point against you", pattern: "Strongest point against[^:*\\n]{1,40}" },
    { key: "doubt", name: "Doubt" },
    { key: "closing", name: "Closing" },
  ],
  judge: [
    { key: "verdict", name: "Verdict" },
    { key: "main_principle", name: "Main principle" },
    { key: "reasons", name: "Reasons" },
    { key: "strongest_objection", name: "Strongest objection" },
    { key: "doubt", name: "Doubt" },
  ],
};

export const VERDICTS = ["JUSTIFIED", "NOT JUSTIFIED"];
const FACT_IDS = ["F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8"];
const MAX_CLOSING_WORDS = 120;

/**
 * A heading stands at the start of a line, may carry a number, marks and a note in parentheses, and ends in ":",
 * "**" or the line end.
 */
function headingPattern(section: Section): RegExp {
  const before = "^[ \\t]*(?:#{1,6}[ \\t]+)?(?:\\*\\*)?(?:\\d+[.)](?:\\*\\*)?[ \\t]*)?(?:\\*\\*)?";
  const after = "(?:[ \\t]*\\([^)\\n]*\\))?[ \\t]*(?:\\*\\*[ \\t]*:?|:(?:\\*\\*)?|$)";
  return new RegExp(`${before}${section.pattern ?? section.name}${after}`, "gim");
}

/** Finds the sections in their fixed order. A section that is not found is left out. */
export function parseSections(kind: Kind, text: string): { sections: Sections; missing: string[]; repeated: string[] } {
  const clean = text.replace(/\r\n/g, "\n");
  const found: { key: string; start: number; bodyStart: number }[] = [];
  const missing: string[] = [];
  const repeated: string[] = [];
  let from = 0;
  for (const section of SECTIONS[kind]) {
    const pattern = headingPattern(section);
    const times = [...clean.matchAll(pattern)].length;
    if (times > 1) repeated.push(`section "${section.name}" appears ${times} times`);
    pattern.lastIndex = from;
    const match = pattern.exec(clean);
    if (!match) {
      missing.push(section.name);
      continue;
    }
    from = match.index + match[0].length;
    found.push({ key: section.key, start: match.index, bodyStart: from });
  }

  const sections: Sections = {};
  found.forEach(({ key, bodyStart }, i) => {
    const body = clean.slice(bodyStart, found[i + 1]?.start);
    sections[key] = body.replace(/\n[ \t]*-{3,}\s*$/, "").trim();
  });
  if (sections.verdict !== undefined) sections.verdict = sections.verdict.replace(/[*`]/g, "").trim();
  return { sections, missing, repeated };
}

/**
 * Splits a list into its items. The first marker, a number or a bullet, sets the kind of list; deeper markers belong
 * to the item above them. The level is read from the markers after the first, because a section is trimmed and its
 * first line has lost its indentation. A text without markers is split into paragraphs, then lines.
 */
export function splitItems(text: string): string[] {
  const numbered = /^ {0,3}(?:#{1,6} +)?(?:\*\*)?(?:(?:Point|Reason) +)?\d+(?:\*\*)?[.):]/i;
  const bullet = /^ {0,3}[-*•] +/;
  const indent = (line: string) => line.length - line.trimStart().length;
  const lines = text.split("\n");
  const first = lines.find((line) => numbered.test(line) || bullet.test(line));
  if (first !== undefined) {
    const marker = numbered.test(first) ? numbered : bullet;
    const level = Math.min(...lines.filter((line) => line !== first && marker.test(line)).map(indent));
    const items: string[] = [];
    for (const line of lines) {
      if (line === first || (marker.test(line) && indent(line) <= level)) items.push(line);
      else if (items.length > 0) items[items.length - 1] += `\n${line}`;
    }
    return items;
  }
  const paragraphs = text.split(/\n\s*\n/).filter((part) => part.trim() !== "");
  // One block of several lines: a model wrote one item per line.
  return paragraphs.length === 1 ? lines.filter((line) => line.trim() !== "") : paragraphs;
}

/** Every fact ID in the text. A range such as "F1–F5" or "F2-F4" counts as each fact in it. */
function factIds(text: string): string[] {
  const ids = new Set(text.match(/\bF\d+\b/g) ?? []);
  for (const range of text.matchAll(/\bF(\d+)\s*[-–—]\s*F(\d+)\b/g)) {
    const [from, to] = [Number(range[1]), Number(range[2])];
    for (let n = from; n <= to && n - from < 20; n++) ids.add(`F${n}`);
  }
  return [...ids].sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)));
}

export function citedFacts(text: string): string[] {
  return factIds(text).filter((id) => FACT_IDS.includes(id));
}

export function formatProblems(kind: Kind, sections: Sections): string[] {
  const problems: string[] = [];
  for (const { key, name } of SECTIONS[kind]) {
    if (!sections[key]?.trim()) problems.push(`section "${name}" is missing or empty`);
  }
  if (sections.verdict && !VERDICTS.includes(sections.verdict)) {
    problems.push(`the verdict is not exactly JUSTIFIED or NOT JUSTIFIED`);
  }
  const words = (sections.closing ?? "").split(/\s+/).filter(Boolean).length;
  if (words > MAX_CLOSING_WORDS) problems.push(`the closing has ${words} words, over 120 words`);
  if (sections.argument && splitItems(sections.argument).length !== 3) {
    problems.push(`the argument has ${splitItems(sections.argument).length} points, not 3 points`);
  }
  if (sections.reasons && splitItems(sections.reasons).length < 2) {
    problems.push("the ruling has fewer than 2 reasons");
  }
  return problems;
}

export function citationProblems(kind: Kind, sections: Sections): string[] {
  const problems = factIds(Object.values(sections).join("\n"))
    .filter((id) => !FACT_IDS.includes(id))
    .map((id) => `cites ${id}, which does not exist`);
  const [list, name] = kind === "advocate" ? [sections.argument, "point"] : [sections.reasons, "reason"];
  splitItems(list ?? "").forEach((item, i) => {
    if (factIds(item).length === 0) problems.push(`${name} ${i + 1} cites no fact ID`);
  });
  return problems;
}

/** Everything that is wrong with an output; an empty list means it can enter the protocol. */
export function checkOutput(kind: Kind, text: string): string[] {
  const { sections, repeated } = parseSections(kind, text);
  return [...repeated, ...formatProblems(kind, sections), ...citationProblems(kind, sections)];
}
