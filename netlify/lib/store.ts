// Reads and writes runs and calls through Supabase's Data API, with the server's secret key.

import type { RunPlan } from "./agent-input.ts";
import type { Message, Usage } from "./openrouter.ts";
import type { Budget, Protocol } from "./protocol.ts";

export interface NewCall {
  run_id: string;
  role_id: string;
  model: string;
  prompt_version: number;
  charge_sheet_version: string;
  input: Message[];
}

/** One request to the model. An agent has several when its format was wrong or its run was resumed. */
export interface Attempt extends Usage {
  outcome: "accepted" | "rejected" | "error";
  reason: string | null;
  /** The text of a rejected answer. An accepted one is the output of the call. */
  output: string | null;
  latency_ms: number;
}

/** Usage and latency are the sums over all attempts. */
export interface CallResult extends Usage {
  status: "complete" | "failed";
  output: string | null;
  failure_reason: string | null;
  attempts: Attempt[];
  latency_ms: number;
}

export interface CallRow extends NewCall, Partial<Usage> {
  status: "running" | "complete" | "failed";
  output: string | null;
  failure_reason: string | null;
  attempts: Attempt[];
  latency_ms?: number | null;
  started_at: string;
}

export interface RunRow extends RunPlan {
  id: string;
  status: "running" | "complete" | "incomplete";
  started_at: string;
  finished_at: string | null;
  protocol: Protocol | null;
  budget: Budget | null;
}

export interface RunResult {
  status: "complete" | "incomplete";
  finished_at: string;
  protocol: Protocol;
  budget: Budget;
}

export interface Store {
  createRun(plan: RunPlan): Promise<string>;
  getRun(runId: string): Promise<RunRow | null>;
  getCalls(runId: string): Promise<CallRow[]>;
  /**
   * Stores the call and its input before the model is asked. Returns the earlier attempts of a failed call that
   * is taken up again (none for a new call), or null when the agent is already running or complete.
   */
  claimCall(call: NewCall): Promise<Attempt[] | null>;
  /** Keeps the attempts so far while the agent is still running. */
  saveAttempts(runId: string, roleId: string, attempts: Attempt[]): Promise<void>;
  finishCall(runId: string, roleId: string, result: CallResult): Promise<void>;
  /** Stores the result unless the run is already complete. Returns whether it was stored. */
  closeRun(runId: string, result: RunResult): Promise<boolean>;
}

/** A background function lives 15 minutes, so a call still "running" after 16 has died. */
export const STALE_MS = 16 * 60 * 1000;

const UNIQUE_VIOLATION = "23505";

export function createSupabaseStore(url: string, key: string, fetchFn: typeof fetch = fetch): Store {
  const request = (method: string, path: string, body?: unknown, prefer = "return=minimal") =>
    fetchFn(`${url}/rest/v1/${path}`, {
      method,
      headers: { apikey: key, "Content-Type": "application/json", Prefer: prefer },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  const requireOk = (response: Response, action: string) => {
    if (!response.ok) throw new Error(`database: could not ${action} (${response.status})`);
  };
  const rows = async <T>(response: Response, action: string): Promise<T[]> => {
    requireOk(response, action);
    return (await response.json()) as T[];
  };
  const eq = (value: string) => `eq.${encodeURIComponent(value)}`;

  return {
    async createRun(plan) {
      const [run] = await rows<{ id: string }>(
        await request("POST", "runs?select=id", plan, "return=representation"),
        "create the run",
      );
      return run!.id;
    },

    async getRun(runId) {
      const [run] = await rows<RunRow>(await request("GET", `runs?select=*&id=${eq(runId)}`), "read the run");
      return run ?? null;
    },

    async getCalls(runId) {
      return rows<CallRow>(await request("GET", `calls?select=*&run_id=${eq(runId)}`), "read the calls");
    },

    async claimCall(call) {
      const response = await request("POST", "calls", call);
      if (response.status !== 409) {
        requireOk(response, "store the call");
        return [];
      }
      const { code } = (await response.json()) as { code?: string };
      if (code !== UNIQUE_VIOLATION) throw new Error("database: could not store the call (409)");

      // One statement in the database, so two requests cannot both take over the same failed call.
      const stale = new Date(Date.now() - STALE_MS).toISOString();
      const open = encodeURIComponent(`(status.eq.failed,and(status.eq.running,started_at.lt."${stale}"))`);
      const [taken] = await rows<{ attempts: Attempt[] }>(
        await request(
          "PATCH",
          `calls?select=attempts&run_id=${eq(call.run_id)}&role_id=${eq(call.role_id)}&or=${open}`,
          { ...call, status: "running", failure_reason: null, started_at: new Date().toISOString(), finished_at: null },
          "return=representation",
        ),
        "take up the failed call",
      );
      return taken ? taken.attempts : null;
    },

    async saveAttempts(runId, roleId, attempts) {
      const response = await request("PATCH", `calls?run_id=${eq(runId)}&role_id=${eq(roleId)}`, { attempts });
      requireOk(response, "store the attempts");
    },

    async finishCall(runId, roleId, result) {
      const response = await request("PATCH", `calls?run_id=${eq(runId)}&role_id=${eq(roleId)}`, {
        ...result,
        finished_at: new Date().toISOString(),
      });
      requireOk(response, "store the result");
    },

    async closeRun(runId, result) {
      // The condition is part of the update, so an older request that finishes late cannot replace a complete run.
      const path = `runs?select=id&id=${eq(runId)}&status=neq.complete`;
      const closed = await rows(await request("PATCH", path, result, "return=representation"), "close the run");
      return closed.length > 0;
    },
  };
}
