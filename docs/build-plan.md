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

## Turn 1: one model, end to end

**Session 3. Full trial and the files of a run (in progress, branch `session-3-full-trial`).**
Open a run with a passcode, 4 advocates, then 3 judges, one repeat after a wrong format, resume of failed
agents, close into protocol and budget with no model call, export to `runs/<id>/`. Gates `verdict-enum`,
`no-merged-verdict`, `judge-isolation`, `advocate-isolation`, `format`, `citations`, `budget-sums`, each with
broken examples. Also: a stakeholder list in `docs/framing.md`, known pitfalls in
`spec/protocol.md`, the type check in CI. First session to end in a pull request.

**Session 4. Interface specification.**
Write `spec/interface.md` before any page exists: the user flow with its failing paths, the
information hierarchy (the 3 verdicts first and together, then reasons, then the 4 arguments, then the budget),
the interaction (a passcode field and one button, nothing more), and the feedback for the slow, failed and empty
states. A trial takes several minutes, so the waiting state matters most. The page shows the charge sheet.
No tally and no overall result anywhere.

**Session 5. Interface and first committed run.**
Build the pages from `spec/interface.md`: start a trial, live progress per agent, the protocol page, and a
public read-only function for protocols. Merge, run a full trial on the live site, export it, commit
`runs/<id>/`. Write in WORKLOG what the outputs showed.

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
| 30 Dec to 1 Jan | Session 3 |
| 2 to 3 Jan | Session 4 |
| 4 to 6 Jan | Session 5 and the first committed run |
| 7 Jan | Session 6 |
| 8 to 10 Jan | Turn 2 |
| 11 to 13 Jan | Turn 3 |
| 14 to 15 Jan | Security review and early submission |
| 16 to 17 Jan | Fixes and buffer |
| 18 Jan | Final submission |
