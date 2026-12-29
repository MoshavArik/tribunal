# Tribunal

Course project for Agentic Software Engineering (HIT, group 62121-2).

The Tribunal puts case TRB-JS-001 (was Jon Snow justified in killing Daenerys Targaryen, in the TV series
Game of Thrones) before a panel of 7 agents: 4 advocates and 3 judges. It returns a protocol of 3 separate,
reasoned verdicts, shown side by side and never merged, and a budget of the tokens and cost of the run.

- Live application: _add the address after the first deploy_
- Stack: Netlify (site and functions), Supabase (run history), OpenRouter (models)

## Where things are

| Path | What it is |
|---|---|
| `docs/framing.md` | Problem statement, definition of done, out of scope |
| `spec/charge-sheet.md` and `.json` | The charge sheet written as a specification |
| `spec/protocol.md` | Trial sequence, isolation rules, protocol and budget formats, gates |
| `prompts/` | The 7 versioned agent prompts and their changelog |
| `gates/` | Verification gates and their tests, run by `npm test` and in CI |
| `netlify/` | Server functions, and the code they use in `netlify/lib/` |
| `supabase/schema.sql` | Database tables for runs and calls |
| `models.json` | Which model drives each role |
| `runs/` | Protocol and budget files of complete runs |
| `CLAUDE.md` | Context file for the coding agent |
| `WORKLOG.md` | What was done, when, and why |
| `docs/build-plan.md` | The sessions planned for the coding agent |
