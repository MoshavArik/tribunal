# Context for the coding agent

## What this project is

The Tribunal: a public web application that runs case TRB-JS-001 before 4 advocate agents and 3 judge agents
and shows 3 separate verdicts side by side. Read `docs/framing.md` first, then `spec/protocol.md`.

## Rules that must never be broken

1. Never merge, tally, summarize or reconcile the 3 verdicts, in code, data or interface.
2. A judge never receives another judge's output. Inputs are built on the server from stored data.
3. The charge sheet text and the prompt files are fixed inputs. Do not rewrite their content. A prompt change
   is a new `vN` file plus an entry in `prompts/CHANGELOG.md`, and only when I ask for it.
4. The OpenRouter key and the Supabase service key live in environment variables on the server. Never in
   the browser bundle, never in the repository.
5. Never invent model output. A failed call is reported as failed.
6. Never backdate commits, never change commit dates, and never write log entries for work that did not
   happen. The history shows only real work, from 28 December 2026 on.

## Stack

- Netlify: static site and Netlify Functions (Node, TypeScript).
- Supabase: Postgres for runs, calls and stored inputs.
- OpenRouter: chat completions API. Model per role from `models.json`.
- Tests: Vitest. `npm test` runs all gates.

## Design decisions already made

- The browser drives the trial: one function call per agent, so no request runs long. Advocates in
  parallel, then judges in parallel.
- `run-agent` is a Netlify background function: free models that reason need minutes, and an ordinary function
  stops after 60 seconds. It stores its result in Supabase, and the browser reads it from there.
- Only free models (IDs ending in `:free`), so nothing is ever charged. The gate `free-models` checks this.
- Starting a run needs `RUN_PASSCODE`. Reading protocols is public.
- Protocol and budget are built from stored outputs with no model call.

## How we work

- I commit before every agent run. Keep each change small enough for one atomic commit.
- I review, commit and push myself, and I write the WORKLOG entry. Do not commit or push unless I ask.
- Write the gate test before the code it guards.
- Do not add dependencies, files or features I did not ask for. Ask when the spec is unclear.
- When you finish, list what you changed and what you did not verify.

## Commands

    npm install
    npm test          # all gates
    npm run typecheck # TypeScript, no output files
    netlify dev       # local site and functions

## Current state

Session 1 done (2026-12-28): TypeScript, Vitest, `netlify.toml` and a GitHub Actions workflow that runs
`npm test`. Three gates live in `gates/`, each a function with a test file next to it: `charge-sheet-sync`,
`prompts-versioned`, `no-secrets`. `netlify.toml` publishes the plain files in `site/`.

Session 2 (2026-12-29): `netlify/functions/run-agent.ts` runs one advocate; its parts are in `netlify/lib/`.
Database tables are in `supabase/schema.sql`, run by hand in the Supabase SQL editor. Judges are refused until
session 3, and nothing creates a run yet. Live at https://arik-tribunal.netlify.app, where one advocate call was
tested. Each deploy costs 15 of 300 free Netlify credits a month, so push once per session, and put
`[skip netlify]` in the message of a push that changes only documents.
Next: session 3 in `docs/build-plan.md`.
Update this section at the end of every session.
