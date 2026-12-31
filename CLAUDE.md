# Context for the coding agent

## What this project is

The Tribunal: a public web application that runs case TRB-JS-001 before 4 advocate agents and 3 judge agents
and shows 3 separate verdicts side by side. Read `docs/framing.md` first, then `spec/protocol.md`,
and `spec/interface.md` before any work on the pages.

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

- Each session works on its own branch and ends in a pull request; `docs/build-plan.md` has the steps.
- I commit before every agent run. One commit for each logical change; the message body says why it changed.
- I review, commit, push and merge myself, and I write the WORKLOG entry. Do not commit, push or merge unless I ask.
- Report with evidence: the command you ran and its output, not "all tests pass".
- Write the gate test before the code it guards.
- Do not add dependencies, files or features I did not ask for. Ask when the spec is unclear.
- When you finish, list what you changed and what you did not verify.

## Commands

    npm install
    npm test          # all gates
    npm run typecheck # TypeScript, no output files
    npm run export-run -- <run-id>   # write a closed run to runs/<run-id>/
    netlify dev       # local site and functions

## Current state

Session 1 done (2026-12-28): TypeScript, Vitest, `netlify.toml` and a GitHub Actions workflow that runs
`npm test`. Three gates live in `gates/`, each a function with a test file next to it: `charge-sheet-sync`,
`prompts-versioned`, `no-secrets`. `netlify.toml` publishes the plain files in `site/`.

Session 2 (2026-12-29): `run-agent` as a background function; its parts are in `netlify/lib/`. Database tables
are in `supabase/*.sql`, run by hand in the Supabase SQL editor, in order. Live at
https://arik-tribunal.netlify.app. A deploy to `main` costs 15 of 300 free Netlify credits a month; pull request
previews are free.

Session 3 (2026-12-30, merged as pull request 1): the full trial. `start-run` opens a run (passcode),
`run-agent` runs advocates and judges with one repeat after a wrong format, `close-run` builds protocol and
budget with no model call, `npm run export-run` writes `runs/<id>/`. The 7 run gates are in
`gates/run-gates.ts` and also check every run committed under `runs/`. No pages yet.
A full trial also works on the live site (run `39fc83bc`).

Session 4 (2026-12-31, branch `session-4-interface-spec`): `spec/interface.md`, text only. It fixes the user flow,
the order on the page, the waiting and failed states, and the 2 read functions that the pages need.
Next: session 5 in `docs/build-plan.md`, the pages.
Update this section at the end of every session.
