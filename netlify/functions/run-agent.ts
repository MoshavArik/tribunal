// POST /api/run-agent { run_id, role_id }, with the header x-run-passcode.
// A background function: the caller gets 202 at once, and the result is stored in Supabase.
// Free models that reason need minutes, and an ordinary Netlify function stops after 60 seconds.

import { env, hasPasscode, storeFromEnv } from "../lib/http.ts";
import { callModel } from "../lib/openrouter.ts";
import { runAgent } from "../lib/run-agent.ts";

export default async (request: Request): Promise<void> => {
  try {
    if (!hasPasscode(request)) throw new Error("wrong passcode");
    const { run_id, role_id } = (await request.json()) as { run_id?: unknown; role_id?: unknown };
    const apiKey = env("OPENROUTER_API_KEY");
    await runAgent(
      {
        root: process.cwd(),
        store: storeFromEnv(),
        callModel: (model, messages) => callModel(model, messages, apiKey),
      },
      String(run_id),
      String(role_id),
    );
  } catch (error) {
    // Not rethrown: Netlify runs a failed background function again.
    console.error("run-agent:", error instanceof Error ? error.message : error);
  }
};

export const config = { path: "/api/run-agent", method: "POST", background: true };
