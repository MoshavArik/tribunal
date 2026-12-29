// Reads and writes runs and calls through Supabase's Data API, with the server's secret key.

import type { Message, Usage } from "./openrouter.ts";

export interface NewCall {
  run_id: string;
  role_id: string;
  model: string;
  prompt_version: number;
  charge_sheet_version: string;
  input: Message[];
}

export interface CallResult extends Usage {
  status: "complete" | "failed";
  output: string | null;
  failure_reason: string | null;
  latency_ms: number;
}

export interface Store {
  getRunStatus(runId: string): Promise<string | null>;
  /** Stores the call and its input. Returns false when this agent already has a call in this run. */
  claimCall(call: NewCall): Promise<boolean>;
  finishCall(runId: string, roleId: string, result: CallResult): Promise<void>;
}

const UNIQUE_VIOLATION = "23505";

export function createSupabaseStore(url: string, key: string, fetchFn: typeof fetch = fetch): Store {
  const request = (method: string, path: string, body?: unknown) =>
    fetchFn(`${url}/rest/v1/${path}`, {
      method,
      headers: { apikey: key, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
  const requireOk = (response: Response, action: string) => {
    if (!response.ok) throw new Error(`database: could not ${action} (${response.status})`);
  };

  return {
    async getRunStatus(runId) {
      const response = await request("GET", `runs?select=status&id=eq.${encodeURIComponent(runId)}`);
      requireOk(response, "read the run");
      const rows = (await response.json()) as { status: string }[];
      return rows[0]?.status ?? null;
    },

    async claimCall(call) {
      const response = await request("POST", "calls", call);
      if (response.status === 409) {
        const { code } = (await response.json()) as { code?: string };
        if (code === UNIQUE_VIOLATION) return false;
      }
      requireOk(response, "store the call");
      return true;
    },

    async finishCall(runId, roleId, result) {
      const filter = `run_id=eq.${encodeURIComponent(runId)}&role_id=eq.${encodeURIComponent(roleId)}`;
      const response = await request("PATCH", `calls?${filter}`, {
        ...result,
        finished_at: new Date().toISOString(),
      });
      requireOk(response, "store the result");
    },
  };
}
