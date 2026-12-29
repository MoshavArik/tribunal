// POST /api/run-agent { run_id, role_id }
// A background function: the caller gets 202 at once, and the result is stored in Supabase.
// Free models that reason need minutes, and an ordinary Netlify function stops after 60 seconds.

import { callModel } from "../lib/openrouter.ts";
import { runAgent } from "../lib/run-agent.ts";
import { createSupabaseStore } from "../lib/store.ts";

function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`environment variable ${name} is not set`);
  return value;
}

export default async (request: Request): Promise<void> => {
  try {
    const { run_id, role_id } = (await request.json()) as { run_id?: unknown; role_id?: unknown };
    const apiKey = env("OPENROUTER_API_KEY");
    const deps = {
      root: process.cwd(),
      store: createSupabaseStore(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY")),
      callModel: (model: string, messages: Parameters<typeof callModel>[1]) => callModel(model, messages, apiKey),
    };
    await runAgent(deps, String(run_id), String(role_id));
  } catch (error) {
    // Not rethrown: Netlify runs a failed background function again.
    console.error("run-agent:", error instanceof Error ? error.message : error);
  }
};

export const config = { path: "/api/run-agent", method: "POST", background: true };
