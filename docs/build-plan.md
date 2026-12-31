# Build plan

Version 2, 30 December 2026. Rewritten after session 2, from what the first sessions showed. Version 1 is in
the git history. The plan follows the specification spiral: build,
run, see what the output shows, revise the spec, build again.

## How one session runs

Each session is one Claude Code run with one goal, on its own branch.

1. **Before.** Main is clean and pushed. Create a branch `session-N-short-name`. Give the agent the goal, the
   limits (what it may not touch), the checks it must pass, and when it must stop and ask.
2. **Build.** The agent writes each test before the code it guards, runs `npm test` and `npm run typecheck`,
   and reports what it changed and what it did not verify, with the commands and their output.
3. **Review.** I read the diff. A fresh reviewer that has not seen the session reads it too (`/code-review`).
   Confirmed findings go back to the agent.
4. **Pull request.** I commit, push the branch and open a pull request. Its description is the
   Merge-Readiness Pack: what matches the spec, what the tests check, hygiene (types, secrets), why the change
   was made, and the trail from goal to checks. Each point shows evidence, not a claim.
5. **Merge.** CI must be green. I merge. Branch protection on `main` refuses a merge with failing checks.
6. **After.** I add the WORKLOG entry and update "Current state" in `CLAUDE.md`.

Netlify builds a free preview for each pull request. Only a merge to `main` costs deploy credits (15 of 300 a
month), so a session costs one deploy.

## Done

- **Session 1 (28 Dec).** Skeleton, CI, gates `charge-sheet-sync`, `prompts-versioned`, `no-secrets`.
- **Session 2 (29 Dec).** `run-agent` for one advocate as a background function, database schema, gate
  `free-models`, live site at https://arik-tribunal.netlify.app.
- **Session 3 (30 Dec).** The full trial: advocates, judges, one repeat after a wrong format, close into protocol and
  budget, export to `runs/<id>/`, 7 gates on the files of a run. First session to end in a pull request.
- **Session 4 (31 Dec).** `spec/interface.md`: user flow, order on the page, waiting, failed and empty states.

## Turn 1: one model, end to end

**Session 5. Interface and a run started from the page.**
Build the page from `spec/interface.md`, in small parts with a commit after each: the 2 public read functions, the
page of a finished trial, then starting a trial with live progress, then failures and continuing.
Merge, run a full trial on the live site, export it, commit `runs/<id>/`. Write in WORKLOG what the outputs showed.

**Session 6. Hygiene.**
A linter in CI, a pre-commit hook that refuses a commit with a secret, branch protection checked. Review the
repository against the Merge-Readiness Pack.

## Turn 2: what the first runs showed

Read the first protocols closely, as product evaluation, apart from the code checks. Known so far: an advocate
mixed up his own bias with Jon's; headings vary ("against me"); answers take 2 to 3 minutes.
For each finding: change the spec or a prompt (new `v2` file and CHANGELOG entry), add or tighten a gate, run
again. For format problems, state the required form twice, at the start and at the end of the input, because a
rule in the middle of a long input gets the least attention.

## Turn 3: from 1 model toward several

Set distinct free models in `models.json`, first for the 3 judges, then for the advocates. Three judges on one
model share its blind spots; different models that disagree are the signal. Record in WORKLOG which model drove
which role and what changed in the rulings, tokens and failures. Add a run history page that shows model and
prompt version per role for every run. Commit each complete run.

## Before submission

- Security review: prompt injection through advocate text, least privilege for keys, the audit
  trail of calls.
- Submit early on the Submit projects page to see the reviewer's checks, and fix what it flags.
- Final submission: repository link and live address before 18 January 2027, 23:59 Israel time.

## Dates

| Dates | Work |
|---|---|
| 30 Dec | Session 3 (done) |
| 31 Dec | Session 4 (done) |
| 1 to 5 Jan | Session 5 and a run started from the page |
| 7 Jan | Session 6 |
| 8 to 10 Jan | Turn 2 |
| 11 to 13 Jan | Turn 3 |
| 14 to 15 Jan | Security review and early submission |
| 16 to 17 Jan | Fixes and buffer |
| 18 Jan | Final submission |
