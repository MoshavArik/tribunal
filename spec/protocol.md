# Protocol specification

Version 0.1. This will change as runs show what the first version missed; each change is logged in WORKLOG.md.

## 1. Sequence of a trial

1. **Open.** Create a run with an ID, the charge sheet version, and the model and prompt version of each role.
2. **Advocates.** Call each of the 4 advocates separately. Input: its prompt and the charge sheet. Nothing else.
3. **Judges.** When all 4 arguments are stored, call each of the 3 judges separately. Input: its prompt, the
   charge sheet, and the 4 arguments in a fixed order (Jon Snow, Tyrion Lannister, Daenerys Targaryen, Grey Worm).
4. **Close.** Build the protocol and the budget from the stored outputs. No model is called in this step.

## 2. Isolation rules

- **ISO-1** An advocate's input never contains another advocate's output.
- **ISO-2** A judge's input never contains another judge's output, verdict or name of verdict.
- **ISO-3** The server builds every input from stored data. The browser sends only a run ID and a role ID,
  never prompt text or arguments.
- **ISO-4** The exact input of every call is stored, so the rules above can be checked afterwards.

## 3. No merged verdict

- **NM-1** The protocol holds a list of exactly 3 rulings. It has no field for a combined, majority, final or overall verdict.
- **NM-2** No model is asked to summarize, compare or reconcile the rulings.
- **NM-3** The interface shows the 3 rulings in 3 equal columns, in the fixed order A, B, C. It shows no tally and no "result".

## 4. Agent output formats

Advocate: Position, Argument (3 points), Strongest point against you, Doubt, Closing (120 words or fewer).
Judge: Verdict, Main principle, Reasons (at least 2), Strongest objection, Doubt.
The full wording is in each prompt. An output that does not parse into its 5 sections is retried once,
then the agent is marked failed.

## 5. The 2 files of a run

Both are written to `runs/<run-id>/` and stored in Supabase.

**`protocol.json`** (and `protocol.md`, the same content for reading)

    run_id, started_at, finished_at, status (complete | incomplete)
    charge_sheet: { case_id, version }
    advocates[4]: { id, side, model, prompt_version, sections{5}, cited_facts[] }
    rulings[3]:   { id, model, prompt_version, verdict, sections{5}, cited_facts[] }
    failures[]:   { role_id, reason }

**`budget.json`**

    run_id
    calls[]: { role_id, model, prompt_tokens, completion_tokens, total_tokens, cost_usd, latency_ms, attempts }
    totals:  { prompt_tokens, completion_tokens, total_tokens, cost_usd }

Token counts and cost come from the router's response, not from an estimate. A free model reports cost 0.

## 6. Verification gates

Run by `npm test` and in CI. No gate, no merge.

| Gate | Fails when |
|---|---|
| `charge-sheet-sync` | `charge-sheet.md` and `.json` differ in any fact, question or rule |
| `prompts-versioned` | There are not exactly 7 role IDs, or a prompt file lacks a version, or `models.json` names an unknown role |
| `verdict-enum` (CS-3) | A verdict is anything other than `JUSTIFIED` or `NOT JUSTIFIED` |
| `no-merged-verdict` (NM-1) | The protocol has other than 3 rulings, or contains a combined-verdict field |
| `judge-isolation` (ISO-2) | A stored judge input contains text from another judge's output |
| `advocate-isolation` (ISO-1) | A stored advocate input contains another advocate's output |
| `format` | An output lacks one of its 5 sections, or a Closing is over 120 words |
| `citations` (CS-4) | An advocate point or judge reason cites no fact ID, or cites one that does not exist |
| `budget-sums` | Totals differ from the sum of the calls, or a call in the protocol has no budget line |
| `free-models` | `models.json` names a model without `:free`, or an ID that can point to different models over time |
| `no-secrets` | A key pattern appears in the repository or in the built site |

Each gate has a test that feeds it a broken example and checks that it fails. A gate that cannot fail proves nothing.

## 7. Failure handling

A failed call (rate limit, overloaded provider, timeout, bad format after one retry) is recorded in
`failures`, shown in the interface with the agent's name and the reason, and the run is marked incomplete.
Judges do not start unless all 4 arguments exist. An incomplete run can be resumed: only the missing agents are called.
