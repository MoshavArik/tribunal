# Interface specification

Version 0.2, in progress: sections 1 and 2 are written. It says what a visitor can do, what the page shows and in
which order, and what happens when a step fails.
How a trial runs on the server is in `spec/protocol.md`; this file only refers to it.

## 1. User flow

There are 2 kinds of visitor. A **reader** has the link and reads trials. A **starter** also has the passcode and can
start a trial or continue one.

### 1.1 Reading a trial

- **UF-1** The address without a run ID opens the newest complete trial. Newest, not best: nobody picks the trial that
  is shown.
- **UF-2** Every trial has its own address, `/?run=<run-id>`. It shows that trial in any state: running, complete or
  incomplete.
- **UF-3** Reading never asks for a passcode and never calls a model.

### 1.2 Starting a trial

1. The starter types the passcode and presses the one button, "Start a trial".
2. The page opens a run (`start-run`) and moves to the address of that run, so the link can be shared at once.
3. The page starts the 4 advocates together, and shows the state of each one until all 4 have finished.
4. When all 4 arguments are stored, the page starts the 3 judges together, and shows the state of each one.
5. When all 3 judges have finished, the page closes the run (`close-run`) and shows the protocol and the budget.

- **UF-4** The browser sends a run ID and a role ID, and the passcode in a header. It never sends prompt text or
  arguments (ISO-3).
- **UF-5** The button is off from the press until the run is open, so a double press cannot open 2 runs.
- **UF-6** The passcode is kept only in the memory of the open page. It is never stored and never part of an address.
- **UF-7** The states come from the database, not from the page that started the trial. A reader who opens the same
  address sees the same progress.
- **UF-8** No verdict is shown until the run is closed. Then all of them appear together, so no judge's verdict gets
  more attention by being first.

### 1.3 When a step fails

| What happens | What the visitor sees | What can be done |
|---|---|---|
| The passcode is wrong | "Wrong passcode" next to the field. No run was opened. | Type it again |
| The run cannot be opened (server or database) | "The trial could not be started", with the reason the server gives | Press the button again |
| An advocate fails | Its name and the reason. The other advocates finish. The judges do not start, and the run closes as incomplete. | Continue the trial |
| A judge fails | Its name and the reason, in its own column. The other rulings are shown. The run closes as incomplete. | Continue the trial |
| An agent was asked to start, but no call is stored after 1 minute | "Did not start" for that agent. `run-agent` answers 202 before it checks anything, so the page cannot learn the reason. | Continue the trial |
| The page that runs the trial is closed | Agents already called finish on the server. The next step does not begin, and the address says the trial was interrupted. | Continue the trial |
| The page loses its connection | "No connection, trying again". The last known states stay on the page. | Nothing: the page keeps trying |
| The run ID in the address is wrong or unknown | "There is no trial with this address", with a link to the newest complete trial | Follow the link |
| There is no complete trial yet | A sentence that says so, and the charge sheet | Start a trial |

### 1.4 Continuing a trial

- **UF-9** An incomplete or interrupted trial shows "Continue this trial" in place of "Start a trial". It asks for the
  passcode.
- **UF-10** Continuing calls only the agents without a stored answer, then goes on from that step: judges if they are
  still missing, then close. Finished arguments and rulings are never asked for again.
- **UF-11** A failed agent is never filled in with invented text, and a failed judge's column is never hidden.

## 2. What the page shows

There is one page. A trial holds about 2,800 words, too many to show at once, so the page puts the verdicts first and
opens the rest on request.

### 2.1 Order on the page

| | Part | What it holds | At first |
|---|---|---|---|
| 1 | Case | The title, the question from the charge sheet, and one sentence on what the Tribunal is | Open |
| 2 | Verdicts | 3 equal columns: the judge's name and approach, the verdict, the main principle | Open |
| 3 | Rulings | In the same 3 columns: reasons, strongest objection, doubt | Open |
| 4 | Arguments | The 4 advocates in their fixed order, each with name, side and position | Position open, the other 4 sections closed |
| 5 | Budget | One line per agent and the totals: model, attempts, tokens, cost, time | Open |
| 6 | Charge sheet | Facts, open questions and evidence rules, word for word from `spec/charge-sheet.json` | Closed |
| 7 | About this trial | Run ID, start and end, status, charge sheet version, prompt version per role | Open |
| 8 | Start a trial | The passcode field and the button | Open |

- **UI-1** On a screen 1280 pixels wide, parts 1 and 2 fit without scrolling, so the 3 verdicts are seen together.
- **UI-2** The start form comes last, because most visitors are readers. While a trial is running, incomplete or
  interrupted, its progress and the "Continue this trial" form stand directly below the case.

### 2.2 Three separate verdicts

- **UI-3** The columns have the same width and style, in the order A, B, C (NM-3). The same row holds the same section,
  so a reader can compare reasons with reasons.
- **UI-4** No text, number, icon or colour counts, compares or combines the verdicts. Words such as "2 of 3",
  "majority", "split", "agree" or "result" do not appear outside the agents' own texts.
- **UI-5** Both verdicts have the same colour and size. Green and red would say that one of them is the right answer.
- **UI-6** On a narrow screen the verdicts stay side by side in 3 columns. Only the longer texts of part 3 stand below
  each other, in the order A, B, C, each under its judge's name.

### 2.3 Evidence

- **UI-7** Every fact ID in an agent's text, such as F3, links to that fact in the charge sheet and opens it. A
  citation can be well formed and still misread the fact; in run `97e72a1b` two judges did this with F3. The reader
  must be able to check it.
- **UI-8** The page says once, above the arguments, that the texts are written by language models and can be wrong.
- **UI-9** An agent's text is shown complete and unchanged. Bold and lists are shown as such. Anything else, HTML
  included, is shown as plain text and never run, because it comes from a model.

### 2.4 Budget

- **UI-10** The numbers are those of `budget.json`. The page calculates nothing.
- **UI-11** A number that the router did not report is shown as "not reported", never as 0. A cost of 0 is shown as 0.
- **UI-12** An agent with more than one attempt shows how many, and its tokens cover all of them.
