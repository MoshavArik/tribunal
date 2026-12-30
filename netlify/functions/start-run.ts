// POST /api/start-run, with the header x-run-passcode. Opens a run and returns { run_id }.

import { planRun } from "../lib/agent-input.ts";
import { reply, storeFromEnv } from "../lib/http.ts";

export default (request: Request) =>
  reply(request, async () => ({ run_id: await storeFromEnv().createRun(planRun(process.cwd())) }));

export const config = { path: "/api/start-run", method: "POST" };
