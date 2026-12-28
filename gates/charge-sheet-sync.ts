// Gate charge-sheet-sync (spec/protocol.md, section 6).
// Fails when spec/charge-sheet.md and spec/charge-sheet.json differ in any fact, question or rule,
// or in the case record, the note to the judges, the excluded evidence or the version.
// Returns one line per difference; an empty list means the two copies agree.

const TABLE_FIELDS: Record<string, string> = {
  "Case ID": "case_id",
  Source: "source",
  Defendant: "defendant",
  Deceased: "deceased",
  "What happened": "what_happened",
  Question: "question",
  "Allowed verdicts": "allowed_verdicts",
  "Type of judgment": "type_of_judgment",
};

const ITEM_GROUPS: Record<string, string> = {
  F: "facts",
  Q: "open_questions",
  R: "evidence_rules",
};

type Json = Record<string, unknown>;

function asRecord(value: unknown): Json {
  return value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Json) : {};
}

/** Reads the parts of the Markdown copy that the JSON copy must repeat. */
export function parseChargeSheetMarkdown(markdown: string): Map<string, string> {
  const text = markdown.replace(/\r\n/g, "\n");
  const found = new Map<string, string>();

  const version = /^Version (\d+(?:\.\d+)*)\./m.exec(text);
  if (version?.[1]) found.set("version", version[1]);

  for (const row of text.matchAll(/^\| (.+?) \| (.+?) \|[ \t]*$/gm)) {
    const key = TABLE_FIELDS[row[1] ?? ""];
    if (key && row[2]) found.set(key, row[2].trim());
  }

  for (const item of text.matchAll(/^- \*\*([FQR]\d+)\*\* (.+)$/gm)) {
    if (item[1] && item[2]) found.set(item[1], item[2].trim());
  }

  const note = /^Note to the judges: (.+)$/m.exec(text);
  if (note?.[1]) found.set("note_to_judges", note[1].trim());

  const notAllowed = /^Not allowed as evidence: (.+)$/m.exec(text);
  if (notAllowed?.[1]) found.set("not_allowed", notAllowed[1].trim());

  return found;
}

/** Flattens the JSON copy into the same keys as the Markdown parse. */
export function flattenChargeSheetJson(json: unknown): Map<string, string> {
  const sheet = asRecord(json);
  const found = new Map<string, string>();

  const plain = ["version", "note_to_judges", "not_allowed", ...Object.values(TABLE_FIELDS)];
  for (const key of plain) {
    const value = sheet[key];
    if (typeof value === "string") found.set(key, value);
    else if (Array.isArray(value)) found.set(key, value.join(" or "));
  }

  for (const group of Object.values(ITEM_GROUPS)) {
    for (const [id, value] of Object.entries(asRecord(sheet[group]))) {
      if (typeof value === "string") found.set(id, value);
    }
  }

  return found;
}

export function checkChargeSheetSync(markdown: string, json: unknown): string[] {
  const fromMarkdown = parseChargeSheetMarkdown(markdown);
  const fromJson = flattenChargeSheetJson(json);
  const problems: string[] = [];

  const required = ["version", "note_to_judges", "not_allowed", ...Object.values(TABLE_FIELDS)];
  const keys = new Set([...required, ...fromMarkdown.keys(), ...fromJson.keys()]);

  for (const key of keys) {
    const md = fromMarkdown.get(key);
    const js = fromJson.get(key);
    if (md === undefined && js === undefined) {
      problems.push(`${key}: missing from both copies`);
    } else if (md === undefined) {
      problems.push(`${key}: in the JSON copy but not in the Markdown copy`);
    } else if (js === undefined) {
      problems.push(`${key}: in the Markdown copy but not in the JSON copy`);
    } else if (md !== js) {
      problems.push(`${key}: the two copies differ. Markdown: "${md}" JSON: "${js}"`);
    }
  }

  // A group in the wrong place (a fact filed under rules, say) would still match by ID above.
  const sheet = asRecord(json);
  for (const [letter, group] of Object.entries(ITEM_GROUPS)) {
    for (const id of Object.keys(asRecord(sheet[group]))) {
      if (!new RegExp(`^${letter}\\d+$`).test(id)) {
        problems.push(`${id}: does not belong in "${group}" of the JSON copy`);
      }
    }
  }

  return problems;
}
