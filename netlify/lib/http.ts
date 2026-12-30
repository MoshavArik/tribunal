// What the functions share: environment variables, the database, the run passcode and replies.

import { createHash, timingSafeEqual } from "node:crypto";
import { RunError } from "./run-agent.ts";
import { createSupabaseStore } from "./store.ts";

export function env(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`environment variable ${name} is not set`);
  return value;
}

export const storeFromEnv = () => createSupabaseStore(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

/** Compares hashes in constant time, so the reply time says nothing about the passcode. */
export function hasPasscode(request: Request): boolean {
  const hash = (text: string) => createHash("sha256").update(text).digest();
  return timingSafeEqual(hash(request.headers.get("x-run-passcode") ?? ""), hash(env("RUN_PASSCODE")));
}

/** Runs an action that needs the passcode and turns its result, or its refusal, into a JSON reply. */
export async function reply(request: Request, action: () => Promise<unknown>): Promise<Response> {
  try {
    if (!hasPasscode(request)) return Response.json({ error: "wrong passcode" }, { status: 401 });
    return Response.json(await action());
  } catch (error) {
    if (error instanceof RunError) return Response.json({ error: error.message }, { status: 409 });
    console.error(error);
    return Response.json({ error: "unexpected error on the server" }, { status: 500 });
  }
}
