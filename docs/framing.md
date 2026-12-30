# Framing document: Tribunal

## Problem statement

A single model asked a hard moral question gives one blended answer and hides the disagreement that makes
the question hard. The Tribunal keeps the disagreement visible. It takes one decision from a well-known
story, has 4 advocates argue it from fixed positions, and has 3 judges rule on it from 3 different sets of
principles. A reader sees 3 separate, reasoned verdicts next to each other and can see where and why they differ.

The reader is the course lecturer and anyone with the public link.

## Stakeholders

| Who | Stake |
|---|---|
| Visitor with the public link | Reads protocols. Cannot start a trial without the passcode. |
| Reviewers of the project | Read the repository and its history, and open the live application. |
| Me | Direct the agent, review, merge, and hold the keys and the passcode. |
| Providers of free models, through OpenRouter | The Tribunal depends on them. They limit free calls per day, are often overloaded, and can withdraw a model. A trial can fail for reasons outside this repository. |
| Netlify and Supabase, free plans | Netlify allows a limited number of deploys a month. Supabase pauses a project that is idle for about a week. |

## Fixed by the course

The panel (4 advocates, 3 judges), the charge sheet, the case TRB-JS-001, and the protocol of separate
verdicts. Everything else is our design.

## Definition of done

Each item can be tested.

1. A visitor to the public address can start a trial and watch it finish without touching a terminal.
2. A finished trial holds 4 advocate arguments and 3 judge rulings, each in its required 5-section format.
3. Each verdict is exactly `JUSTIFIED` or `NOT JUSTIFIED`.
4. The protocol page shows the 3 verdicts side by side. No field, sentence or label states a combined or majority verdict.
5. No judge's input contains another judge's output. A gate proves this from the stored inputs.
6. Every run writes 2 files: a protocol and a budget with tokens and cost per agent and in total.
7. The model for each role is set in `models.json`, and the protocol records the model and prompt version used for each role.
8. At least 1 complete run with 1 model for all roles, and at least 1 complete run with several distinct models, are in `runs/`.
9. When a model call fails or hits a limit, the application says which agent failed and why, and the run is marked incomplete. It never fills the gap with invented text.
10. All gates in `spec/protocol.md` pass in CI on the main branch.
11. The API key is never sent to the browser and is not in the repository.

## Out of scope

- Cases other than TRB-JS-001, and editing the charge sheet in the application.
- A merged, majority or "final" verdict of any kind.
- Rounds of rebuttal between advocates, or discussion between judges.
- User accounts. A run passcode limits who can start a trial; reading protocols is public.
- A formal comparison or ranking of models.
- Quotes or page references from the judges' books.
- Mobile app, translations, payments.
