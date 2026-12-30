import { existsSync, readdirSync, readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { planRun } from "../netlify/lib/agent-input.ts";
import { closeRun } from "../netlify/lib/close-run.ts";
import { fakeModel, memoryStore, JUDGE_OUTPUT } from "../netlify/lib/fixtures.ts";
import { ModelCallError } from "../netlify/lib/openrouter.ts";
import { protocolMarkdown } from "../netlify/lib/protocol.ts";
import { ADVOCATES, JUDGES } from "../netlify/lib/roles.ts";
import { runAgent } from "../netlify/lib/run-agent.ts";
import {
  checkAdvocateIsolation, checkBudgetSums, checkCitations, checkFormat, checkJudgeIsolation,
  checkNoMergedVerdict, checkRun, checkVerdictEnum, type RunFiles,
} from "./run-gates.ts";

const GREY = "grey-worm";
const JUDGE_A = "judge-a-duty-and-right";
const JUDGE_B = "judge-b-harm-and-liberty";

/** A full trial through the real code, with only the model faked. */
async function trial(callModel = fakeModel): Promise<RunFiles> {
  const { store } = memoryStore();
  const runId = await store.createRun(planRun("."));
  const deps = { root: ".", store, callModel };
  await Promise.all(ADVOCATES.map((a) => runAgent(deps, runId, a.id)));
  await Promise.allSettled(JUDGES.map((j) => runAgent(deps, runId, j.id)));
  const { protocol, budget } = await closeRun(store, runId);
  return structuredClone({ protocol, budget, calls: await store.getCalls(runId), markdown: protocolMarkdown(protocol) });
}

let run: any; // broken on purpose below
beforeEach(async () => { run = await trial(); });
const call = (id: string) => run.calls.find((c: any) => c.role_id === id);

describe("gates on a run", () => {
  it("all pass on a complete run", () => {
    expect(run.protocol.status).toBe("complete");
    expect(checkRun(run)).toEqual([]);
  });

  it("all pass on an honest incomplete run, which names the failed agent and the judges not started", async () => {
    const failing: typeof fakeModel = async (model, messages) => {
      if (messages[0]!.content.includes(`id: ${GREY}`)) throw new ModelCallError("the model is overloaded");
      return fakeModel(model, messages);
    };
    const incomplete = await trial(failing);
    expect(incomplete.protocol.status).toBe("incomplete");
    expect(incomplete.protocol.rulings).toEqual([]);
    expect(incomplete.protocol.failures.map((f) => f.role_id)).toEqual([GREY, ...JUDGES.map((j) => j.id)]);
    expect(incomplete.protocol.failures[0]!.reason).toBe("the model is overloaded");
    expect(checkRun(incomplete)).toEqual([]);
  });

  it("verdict-enum fails on any other verdict", () => {
    run.protocol.rulings[1].verdict = "UNDECIDED";
    expect(checkVerdictEnum(run)).toHaveLength(1);
  });

  it("verdict-enum fails when the verdict differs from the judge's own section", () => {
    run.protocol.rulings[1].verdict = "JUSTIFIED";
    expect(checkVerdictEnum(run)).toHaveLength(1);
  });

  it("no-merged-verdict fails on a missing ruling, a fourth ruling or a changed order", () => {
    const [a, b, c] = run.protocol.rulings;
    for (const rulings of [[a, b], [a, b, c, a], [b, a, c]]) {
      run.protocol.rulings = rulings;
      expect(checkNoMergedVerdict(run)).not.toEqual([]);
    }
  });

  it("no-merged-verdict fails on a combined field, at any depth and under any name", () => {
    for (const field of ["final_verdict", "majority", "tally", "summary"]) {
      expect(checkNoMergedVerdict({ ...run, protocol: { ...run.protocol, [field]: "x" } }), field).toHaveLength(1);
    }
    run.protocol.rulings[0].agrees_with = [JUDGE_B];
    expect(checkNoMergedVerdict(run)).toHaveLength(1);
    run = { ...run, budget: { ...run.budget, overall: "NOT JUSTIFIED" } };
    expect(checkNoMergedVerdict(run)).toHaveLength(2);
  });

  it("no-merged-verdict fails when protocol.md says anything that protocol.json does not", () => {
    const good = run.markdown;
    expect(checkNoMergedVerdict({ ...run, markdown: good.replace(/\n/g, "\r\n") })).toEqual([]);
    for (const markdown of [`${good}\nOverall: JUSTIFIED 2 to 1\n`, good.replace("NOT JUSTIFIED", "JUSTIFIED")]) {
      expect(checkNoMergedVerdict({ ...run, markdown })).toHaveLength(1);
    }
  });

  it("judge-isolation fails when a judge saw another judge's ruling, or only its verdict", () => {
    const before = call(JUDGE_B).input[2].content;
    for (const leak of [JUDGE_OUTPUT(JUDGE_A), "Judge A ruled: NOT JUSTIFIED"]) {
      call(JUDGE_B).input[2].content = `${before}\n\n${leak}`;
      expect(checkJudgeIsolation(run)).toHaveLength(1);
    }
  });

  it("judge-isolation fails when an argument was changed or left out", () => {
    call(JUDGE_B).input[2].content = call(JUDGE_B).input[2].content.replace("Third point by grey-worm", "Weak point");
    expect(checkJudgeIsolation(run)).toHaveLength(1);
  });

  it("advocate-isolation fails when an advocate saw another advocate's argument", () => {
    call(GREY).input.push({ role: "user", content: call("jon-snow").output });
    expect(checkAdvocateIsolation(run)).toHaveLength(1);
  });

  it("isolation fails when the stored input of an agent is missing", () => {
    run.calls = run.calls.filter((c: any) => c.role_id !== JUDGE_A);
    expect(checkJudgeIsolation(run)).toHaveLength(1);
  });

  it("format fails on an empty section and on a closing over 120 words", () => {
    run.protocol.rulings[0].sections.doubt = "";
    run.protocol.advocates[0].sections.closing = "word ".repeat(121);
    expect(checkFormat(run)).toHaveLength(2);
  });

  it("format fails when the protocol differs from what the agent wrote", () => {
    run.protocol.advocates[0].sections.position = "Something the agent never said (F1).";
    expect(checkFormat(run)).toHaveLength(1);
  });

  it.each([["model", "other/model:free"], ["prompt_version", 9], ["cited_facts", []]])(
    "format fails when the protocol records another %s than the stored call", (field, value) => {
      run.protocol.rulings[0][field] = value;
      expect(checkFormat(run)).toHaveLength(1);
    },
  );

  it("format fails when an advocate is shown on the other side", () => {
    run.protocol.advocates[0].side = run.protocol.advocates[3].side;
    expect(checkFormat(run)).toHaveLength(1);
  });

  it("format fails when a stored answer holds two rulings", () => {
    call(JUDGE_A).output += `\n\n${JUDGE_OUTPUT(JUDGE_A, "JUSTIFIED")}`;
    expect(checkFormat(run).join()).toMatch(/appears 2 times/);
  });

  it("citations fails on a missing and on an invented fact ID", () => {
    const { sections } = run.protocol.advocates[0];
    sections.argument = sections.argument.replace("(F2)", "").replace("F6", "F12");
    expect(checkCitations(run)).toHaveLength(2);
  });

  it("budget-sums fails when a failed agent's tokens are left out of the budget", async () => {
    const failing: typeof fakeModel = async (model, messages) => {
      const answer = await fakeModel(model, messages);
      return messages[0]!.content.includes(`id: ${GREY}`) ? { ...answer, text: "bad format" } : answer;
    };
    run = await trial(failing);
    expect(checkBudgetSums(run)).toEqual([]);
    run.budget.calls = run.budget.calls.filter((line: any) => line.role_id !== GREY);
    run.budget.totals = { prompt_tokens: 300, completion_tokens: 150, total_tokens: 450, cost_usd: 0 };
    expect(checkBudgetSums(run)).toHaveLength(1);
  });

  it("budget-sums fails on a wrong total, a wrong line and a missing line", () => {
    const good = structuredClone(run.budget);
    run.budget.totals.total_tokens += 1;
    expect(checkBudgetSums(run)).toHaveLength(1);
    run.budget = structuredClone(good);
    run.budget.calls[0].prompt_tokens += 5;
    expect(checkBudgetSums(run).length).toBeGreaterThan(0);
    run.budget = structuredClone(good);
    run.budget.calls.pop();
    expect(checkBudgetSums(run).length).toBeGreaterThan(0);
  });
});

describe("runs in the repository", () => {
  const ids = existsSync("runs") ? readdirSync("runs", { withFileTypes: true }).filter((d) => d.isDirectory()) : [];
  it.each(ids.map((d) => d.name).concat(ids.length ? [] : ["(no runs yet)"]))("%s passes every gate", (id) => {
    if (id === "(no runs yet)") return;
    const read = (name: string) => JSON.parse(readFileSync(`runs/${id}/${name}.json`, "utf8"));
    const files: RunFiles = {
      protocol: read("protocol"), budget: read("budget"), calls: read("calls"),
      markdown: readFileSync(`runs/${id}/protocol.md`, "utf8"),
    };
    expect(files.protocol.run_id).toBe(id);
    expect(checkRun(files)).toEqual([]);
  });
});
