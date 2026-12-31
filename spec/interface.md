# Interface specification

Version 0.1, in progress: section 1 is written. It says what a visitor can do and what happens when a step fails.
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
