// POST /api/close-run { run_id }, with the header x-run-passcode. Returns { protocol, budget }.

import { closeRun } from "../lib/close-run.ts";
import { reply, storeFromEnv } from "../lib/http.ts";

export default (request: Request) =>
  reply(request, async () => {
    const { run_id } = (await request.json()) as { run_id?: unknown };
    return closeRun(storeFromEnv(), String(run_id));
  });

export const config = { path: "/api/close-run", method: "POST" };
