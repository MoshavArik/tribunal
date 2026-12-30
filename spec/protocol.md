# Protocol specification

Version 0.3. This will change as runs show what the first version missed; each change is logged in WORKLOG.md.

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
The full wording is in each prompt. An output with a missing section, a wrong verdict, a closing that is too long,
a wrong number of points or reasons, or a point or reason without a valid fact ID is asked for once more, with
the same input. After a second wrong output the agent is marked failed. Every attempt is stored, and its tokens count.

A section heading that appears twice is also a wrong output: a draft and a final ruling in one answer must not leave
the choice to the parser. The verdict is read without bold or code marks; anything else that differs from `JUSTIFIED`
or `NOT JUSTIFIED`, even a full stop or other capitals, is a wrong output (CS-3).

Headings may differ in numbering and marks (`**1. Position**`, `## Position`, `**1.** **Position**`) and may hold a
note in parentheses (`**Argument (3 points)**`). "Strongest point against you" may end
in other words, because a model that speaks as the advocate writes "against me".

## 5. The 2 files of a run

Both are stored in Supabase when the run closes. `npm run export-run -- <run-id>` writes them to `runs/<run-id>/`,
with a third file, `calls.json`: the exact input, output and attempts of every call. The gates need it to prove
isolation from the stored inputs. A run that was resumed after it was closed must be closed again before it is exported.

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

Token counts and cost come from the router's response, not from an estimate, and are summed over all attempts.
A free model reports cost 0. A number the router did not report is `null`.

## 6. Verification gates

Run by `npm test` and in CI. No gate, no merge.

| Gate | Fails when |
|---|---|
| `charge-sheet-sync` | `charge-sheet.md` and `.json` differ in any fact, question or rule |
| `prompts-versioned` | There are not exactly 7 role IDs, or a prompt file lacks a version, or `models.json` names an unknown role |
| `verdict-enum` (CS-3) | A verdict is anything other than `JUSTIFIED` or `NOT JUSTIFIED` |
| `no-merged-verdict` (NM-1) | A complete protocol has other than the 3 rulings in order, or any file holds a field that is not in section 5, or `protocol.md` differs from `protocol.json` |
| `judge-isolation` (ISO-2) | A stored judge input holds anything besides its prompt, the charge sheet and the 4 arguments, word for word |
| `advocate-isolation` (ISO-1) | A stored advocate input holds anything besides its prompt and the charge sheet, word for word |
| `format` | An output lacks one of its 5 sections or repeats one, a Closing is over 120 words, or the protocol differs from the stored call in text, model, prompt version, side or cited facts |
| `citations` (CS-4) | An advocate point or judge reason cites no fact ID, or cites one that does not exist |
| `budget-sums` | Totals differ from the sum of the calls, or a stored call, failed ones included, has no budget line |
| `free-models` | `models.json` names a model without `:free`, or an ID that can point to different models over time |
| `no-secrets` | A key pattern appears in the repository or in the built site |

Each gate has a test that feeds it a broken example and checks that it fails. A gate that cannot fail proves nothing.

## 7. Limits on a run

A run makes at most 2 requests per agent each time it is started or resumed: one call, and one repeat after a
wrong format. An agent that is running or complete cannot be called again. Only free models are allowed, and
starting or resuming needs the passcode.

## 8. Known pitfalls

Each was met in a real call. They are written down once so they are solved once.

- **Free models are often unavailable.** Of 7 free models tried on 29 December 2026, 1 answered. A failed call is
  recorded and the run can be resumed later; it is never replaced by invented text.
- **An answer takes 1.5 to 4 minutes**, because the model reasons at length. An ordinary Netlify function stops
  after 60 seconds, so `run-agent` runs in the background and the interface must show the waiting state.
- **Headings vary.** Models number them, bold them, or change "against you" to "against me". The parser accepts
  these forms; a missing section is still a failure.
- **A well-formed answer can still be wrong.** One advocate attributed his own bias to the defendant. No format
  check catches this; only reading the protocol does.
- **Reasoning tokens dominate the budget.** One call used about 10,000 tokens, most of them reasoning, so a trial
  uses far more than its visible text suggests.

## 9. Failure handling

A failed call (rate limit, overloaded provider, timeout, bad format after one retry) is recorded in
`failures`, shown in the interface with the agent's name and the reason, and the run is marked incomplete.
Judges do not start unless all 4 arguments exist. An incomplete run can be resumed: only the missing agents are called.

A rejected answer is stored before the second try. Storing a finished answer is tried 3 times, because the answer took
minutes to get. A run that is complete is never replaced by the result of an older close request.
