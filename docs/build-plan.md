# Build plan

Each session is one Claude Code run with one goal. Before each one: commit. After each one: run the gates,
read the diff, commit with a message that says what changed, and add a WORKLOG entry.
The plan follows the specification spiral: build, run, see what the output shows, revise the spec, build again.

## Before session 1 (by hand)

1. Create a public GitHub repository and push these files as the first commits.
2. Create an OpenRouter account and key. Pick one model and put its ID in `models.json` as `default`.
3. Create a Netlify account and link the repository.
4. Create a Supabase project. Keep the URL and the service role key for the Netlify environment variables.

## Turn 1: one model, end to end

**Session 1. Skeleton and gates that need no model.**
Prompt: "Read CLAUDE.md, docs/framing.md and spec/protocol.md. Set up a Netlify project with TypeScript and
Vitest. Implement only these gates with a failing example for each: charge-sheet-sync, prompts-versioned,
no-secrets. Add a GitHub Actions workflow that runs npm test. No application code yet."

**Session 2. One agent call.**
Prompt: "Add a Netlify function run-agent that takes a run ID and a role ID, builds the input on the server
from the prompt file and spec/charge-sheet.json, calls OpenRouter with the model from models.json, and
returns the text with token usage. Add the Supabase schema for runs and calls, storing the exact input of
each call. Test with the OpenRouter call mocked."

**Session 3. Full trial and the 2 files.**
Prompt: "Implement the sequence in spec/protocol.md sections 1, 5 and 7: 4 advocates, then 3 judges, then
build protocol and budget with no model call. Implement the gates verdict-enum, no-merged-verdict,
judge-isolation, advocate-isolation, format, citations and budget-sums, each with a failing example."

**Session 4. Interface and deploy.**
Prompt: "Build the pages: start a trial (passcode), live progress per agent, and the protocol page with the
3 rulings in 3 equal columns and the budget below. No tally, no overall result. Then deploy to Netlify."

Run a full trial on the live site. Commit `runs/<id>/`. Write in WORKLOG what the outputs showed.

## Turn 2: what the first runs showed

Read the first protocols closely. Typical findings: outputs that break the format, missing fact IDs,
guesses not labeled as guesses, a judge ruling on Daenerys's character and not on the question.
For each finding: change the spec or a prompt (new `v2` file and CHANGELOG entry), add or tighten a gate, run again.

## Turn 3: from 1 model toward several

Set distinct models per role in `models.json`, first for the 3 judges, then for the advocates. Run again.
Record in WORKLOG which model drove which role and what changed in the rulings, cost and failures.
Add a run history page that shows model and prompt version per role for every run.

## Before submission

Review the repository against the Merge-Readiness Pack from class 10 and the security points from module 17
(prompt injection through advocate text, least privilege for keys, audit trail of calls).
Submit the repository link and the live address on the Submit projects page before 18 January 2027, 23:59.
