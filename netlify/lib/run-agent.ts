// Runs one agent of one run: build the input, store it, call the model, check and store what came back.

import { buildAdvocateInput, buildJudgeInput, chargeSheetVersion } from "./agent-input.ts";
import { ModelCallError, NO_USAGE, sumUsage, type Message, type ModelResult } from "./openrouter.ts";
import { checkOutput } from "./output.ts";
import { ROLES } from "./roles.ts";
import type { Attempt, CallResult, Store } from "./store.ts";

export interface Deps {
  /** Folder that holds prompts/, spec/ and models.json. */
  root: string;
  store: Store;
  callModel: (model: string, messages: Message[]) => Promise<ModelResult>;
  /** Waits between tries to store a finished answer. */
  retryDelaysMs?: number[];
}

/** An answer took minutes to get, so a short failure of the database must not lose it. */
async function withRetries(action: () => Promise<void>, delaysMs: number[]): Promise<void> {
  for (const delay of delaysMs) {
    try {
      return await action();
    } catch (error) {
      console.error("trying again:", error);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
  return action();
}

/** A refusal that is safe to show to the person who asked. */
export class RunError extends Error {}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function requireRunId(runId: string): void {
  if (!UUID.test(runId)) throw new RunError("the run ID is not valid");
}

export async function runAgent(deps: Deps, runId: string, roleId: string): Promise<CallResult> {
  requireRunId(runId);
  const role = ROLES.find((r) => r.id === roleId);
  if (!role) throw new RunError(`unknown role "${roleId}"`);

  const run = await deps.store.getRun(runId);
  if (!run) throw new RunError(`there is no run ${runId}`);
  if (run.status === "complete") throw new RunError(`run ${runId} is closed`);
  const plan = run.roles[roleId];
  if (!plan) throw new RunError(`run ${runId} has no model for ${roleId}`);
  if (run.charge_sheet_version !== chargeSheetVersion(deps.root)) {
    throw new RunError(`run ${runId} was opened with another version of the charge sheet`);
  }

  let input: Message[];
  if (role.kind === "advocate") {
    input = buildAdvocateInput(deps.root, roleId, plan.prompt_version);
  } else {
    const outputs: Record<string, string> = {};
    for (const call of await deps.store.getCalls(runId)) {
      if (call.status === "complete" && call.output) outputs[call.role_id] = call.output;
    }
    input = buildJudgeInput(deps.root, roleId, plan.prompt_version, outputs);
  }

  // The input is stored before the call, so it can be checked even when the call fails (ISO-4).
  const earlier = await deps.store.claimCall({
    run_id: runId,
    role_id: roleId,
    model: plan.model,
    prompt_version: plan.prompt_version,
    charge_sheet_version: run.charge_sheet_version,
    input,
  });
  if (!earlier) throw new RunError(`${roleId} is already running or complete in run ${runId}`);

  const attempts = [...earlier];
  let output: string | null = null;
  // A wrong format is asked for once more, with the same input. A failed call is not: the run can be resumed.
  for (let tries = 0; tries < 2 && output === null; tries++) {
    const started = Date.now();
    const record = (attempt: Omit<Attempt, "latency_ms">) =>
      attempts.push({ ...attempt, latency_ms: Date.now() - started });
    try {
      const { text, usage } = await deps.callModel(plan.model, input);
      const problems = checkOutput(role.kind, text);
      if (problems.length === 0) {
        record({ outcome: "accepted", reason: null, output: null, ...usage });
        output = text;
      } else {
        record({ outcome: "rejected", reason: `wrong format: ${problems.join("; ")}`, output: text, ...usage });
        // Stored now, so it survives if the function dies later. finishCall stores it again, so a failure can wait.
        await deps.store.saveAttempts(runId, roleId, attempts).catch((error) => console.error(error));
      }
    } catch (error) {
      const known = error instanceof ModelCallError;
      if (!known) console.error(error);
      const reason = known ? error.message : "unexpected error on the server";
      record({ outcome: "error", reason, output: null, ...(known ? error.usage : NO_USAGE) });
      break;
    }
  }

  const result: CallResult = {
    status: output === null ? "failed" : "complete",
    output,
    failure_reason: output === null ? attempts.at(-1)!.reason : null,
    attempts,
    ...sumUsage(attempts),
    latency_ms: attempts.reduce((sum, attempt) => sum + attempt.latency_ms, 0),
  };
  await withRetries(() => deps.store.finishCall(runId, roleId, result), deps.retryDelaysMs ?? [1_000, 4_000]);
  return result;
}
