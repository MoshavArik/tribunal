# Work log

One entry per working session, newest at the bottom. Each entry says what was run, what changed, what
failed, and which commit holds it. Written at the time of the work.

## 2026-12-28: repository start

- Earlier local work on the Tribunal was lost before it was pushed to GitHub. Nothing from it is in this
  repository. This repository starts today, and its history shows only work done from today on.
- Read the asset pack (v1.0) and the project rules on theagentic.work.
- Added the framing document, the charge sheet as a specification (stable IDs F1 to F8, Q1 to Q6, R1 to R5),
  the protocol specification, version 1 of the 7 agent prompts, the build plan, and the context file.
- Drafted with Claude; reviewed by me before committing.
- Decisions: course stack (Netlify, Supabase, OpenRouter). The browser calls one function per agent, so no
  single request runs long. Judge isolation is enforced on the server.
- How we work: Claude Code writes and tests; I review, commit and push, and I keep this log.
- Commit: the first commit of the repository.

## 2026-12-28: session 1, skeleton and the first three gates

- Agent run (Claude Code). Goal: session 1 of `docs/build-plan.md`.
- Added `package.json`, `tsconfig.json`, `netlify.toml` and `.github/workflows/ci.yml` (runs `npm test`).
  Dev dependencies: typescript, vitest, @types/node. No application code.
- Added three gates in `gates/`, each test file written before the gate it guards:
  - `charge-sheet-sync`: compares facts, questions and rules by ID, and also the case record, the note to
    the judges, the excluded evidence and the version.
  - `prompts-versioned`: exactly 7 role IDs (4 advocates, 3 judges), file name `<id>.v<N>.md` agreeing with
    the header, no unknown role in `models.json`.
  - `no-secrets`: scans every file git tracks or would track, plus `dist/` when it exists, for key patterns
    and for environment lines that carry a value. Reports file and line, never the secret.
- Each gate has broken examples that make it fail (a reworded fact, a missing role, a fake key built at
  run time, and others). Result: 3 test files, 25 tests, all pass; `tsc --noEmit` clean.
- Not verified: `netlify.toml` is untested; there is no Netlify site yet and nothing builds `dist`.
  The GitHub Actions workflow has to pass after the first push.
- Decision: `no-secrets` skips files that git ignores, so a local `.env` does not fail the gate. The built
  site in `dist/` is scanned although git ignores it, because the browser receives it.
- Next: OpenRouter key and model ID in `models.json`, Netlify site, then session 2.
- Commit: the second commit of the repository.

## 2026-12-29: session 2, one agent call

- Set up OpenRouter (free models only) and Supabase, and created the database tables.
- Claude Code added the function that runs one advocate, and a gate that allows only free models.
- Most free models I tried were overloaded or failed. `nvidia/nemotron-3.5-lightning:free` worked, so we use it.
- It needs 2 to 3 minutes per answer, so the function runs in the background and saves the result.
- Tested for real with Tyrion: the full argument was saved in the database, cost 0.
- Found: in another test, Grey Worm's argument mixed up his own bias with Jon's. To check in the full runs.
- First Netlify deploy failed: there was no website folder to publish. Added a simple start page in `site/`.
- The site was private at first; I made it public: https://arik-tribunal.netlify.app
- Tested on the live site with Daenerys: answer in 91 seconds, saved in the database, cost 0.
- Found: Daenerys changed a heading to "Strongest point against me". Session 3 must handle this.
- Each deploy costs 15 of the 300 free Netlify credits a month, so I push once per session.
- Next: session 3, the full trial with the judges.