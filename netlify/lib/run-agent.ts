// Runs one agent of one run: build the input, store it, call the model, store what came back.

import { buildAdvocateInput } from "./agent-input.ts";
import { ModelCallError, type Message, type ModelResult } from "./openrouter.ts";
import type { CallResult, Store } from "./store.ts";

export interface Deps {
  /** Folder that holds prompts/, spec/ and models.json. */
  root: string;
  store: Store;
  callModel: (model: string, messages: Message[]) => Promise<ModelResult>;
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function runAgent(deps: Deps, runId: string, roleId: string): Promise<CallResult> {
  if (!UUID.test(runId)) throw new Error("the run ID is not valid");
  const input = buildAdvocateInput(deps.root, roleId);

  const runStatus = await deps.store.getRunStatus(runId);
  if (runStatus !== "running") throw new Error(`run ${runId} is ${runStatus ?? "unknown"}, not running`);

  // The input is stored before the call, so it can be checked even when the call fails (ISO-4).
  const claimed = await deps.store.claimCall({
    run_id: runId,
    role_id: roleId,
    model: input.model,
    prompt_version: input.promptVersion,
    charge_sheet_version: input.chargeSheetVersion,
    input: input.messages,
  });
  if (!claimed) throw new Error(`${roleId} already has a call in run ${runId}`);

  const started = Date.now();
  let result: CallResult;
  try {
    const { text, usage } = await deps.callModel(input.model, input.messages);
    result = { status: "complete", output: text, failure_reason: null, ...usage, latency_ms: Date.now() - started };
  } catch (error) {
    if (!(error instanceof ModelCallError)) console.error(error);
    result = {
      status: "failed",
      output: null,
      failure_reason: error instanceof ModelCallError ? error.message : "unexpected error on the server",
      prompt_tokens: null,
      completion_tokens: null,
      total_tokens: null,
      cost_usd: null,
      latency_ms: Date.now() - started,
    };
  }
  await deps.store.finishCall(runId, roleId, result);
  return result;
}
