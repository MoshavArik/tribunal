# Charge sheet specification: TRB-JS-001

Version 1.0. Source: course asset pack "Tribunal, Jon Snow Case Asset Pack", version 1.0.

This file is the specification of the case. The application reads the machine-readable copy,
`spec/charge-sheet.json`, and gives the same text to every agent. The two files must say the same thing;
the gate `charge-sheet-sync` fails when they differ.

The case content is fixed by the course. We do not edit facts, questions or rules. What we own is the
structure: stable IDs, so that every argument and ruling can cite its evidence and a gate can check the citation.

## 1. Case record

| Field | Value |
|---|---|
| Case ID | TRB-JS-001 |
| Source | HBO TV series Game of Thrones, up to and including Season 8, Episode 6, "The Iron Throne" |
| Defendant | Jon Snow (Aegon Targaryen) |
| Deceased | Daenerys Targaryen |
| What happened | After the fall of King's Landing, Jon Snow stabbed Daenerys Targaryen to death in the throne room. He did it on purpose. |
| Question | Was Jon Snow justified in killing Daenerys Targaryen on purpose? Judge this by what he knew at that moment, and by what he could sensibly expect to happen next. |
| Allowed verdicts | JUSTIFIED or NOT JUSTIFIED |
| Type of judgment | The judge decides whether the killing was right, in moral and political terms, and explains why. Real-world criminal law plays no part here. |

## 2. Agreed factual record (F1 to F8)

- **F1** Daenerys had claimed the Iron Throne. She commanded the dragon Drogon, the Unsullied army, and the Dothraki riders.
- **F2** The defenses of King's Landing had collapsed, and the bells had rung to signal surrender. Daenerys then kept attacking the city with Drogon. She killed huge numbers of soldiers and ordinary people.
- **F3** Jon saw the city destroyed and its people killed. He also saw Grey Worm, acting on Daenerys's authority, execute Lannister soldiers who had surrendered.
- **F4** After the battle, Daenerys gave a public speech. She called the conquest a liberation. She said she planned to free other lands beyond King's Landing in the same way.
- **F5** Tyrion warned Jon that Daenerys was a danger to others, including Jon's sisters. Jon then asked Daenerys to spare Tyrion and to show mercy to people who opposed her. As Jon understood her answer, she refused.
- **F6** Jon met Daenerys alone in the throne room. She was not attacking him when he stabbed her. She had no trial and no warning.
- **F7** Jon loved Daenerys and had sworn loyalty to her. By birth, he also had his own claim to the throne, which competed with hers. He had said many times that he did not want to use it.
- **F8** Earlier, Daenerys had freed enslaved people. She had also fought the Army of the Dead, and she lost much in that war, both personally and militarily.

## 3. Open questions (Q1 to Q6)

- **Q1** Urgency: Was more mass killing close enough, and likely enough, to justify killing Daenerys to prevent it?
- **Q2** Necessity: Could Jon realistically have stopped her without killing her? He might have arrested or restrained her, negotiated, withdrawn his support, or opposed her in public.
- **Q3** Authority: Did Jon have any right to kill without a public process? Does it matter that the lawful institutions had collapsed?
- **Q4** Motive: Why did Jon act? Was it mainly to protect others, because Tyrion persuaded him, out of fear for his family, or for a mix of these reasons?
- **Q5** Proportion: Was killing one ruler a fair price for the harm it might prevent? Weigh this against the risks it created: a fight over who rules next, revenge, and civil war.
- **Q6** Responsibility: How much should each of these count: Daenerys's earlier achievements, her recent losses, her orders, her stated plans, and what she was still able to do?

Note to the judges: Leave aside the general question of whether Daenerys was a good or evil person. Decide one thing only: was Jon justified in killing her at that moment, based on these facts?

## 4. Rules for using evidence (R1 to R5)

- **R1** Judge Jon's decision by what he could reasonably know at the time. Ignore what viewers learned later and anything that happened afterwards.
- **R2** Keep what people actually did apart from guesses about what they would do. If you make a prediction, say so, and list the facts behind it.
- **R3** Treat each suggested alternative as a "what if". For each one, ask: Could it work? Was there time? Who controlled Drogon and the armies? What would failure cost?
- **R4** Weigh Daenerys's good deeds and her later wrongs together. Her earlier good acts do not cancel what she did later. Her later wrongs do not wipe out what her past shows about her aims and character.
- **R5** An advocate's claim counts as evidence only when the agreed facts or the TV series support it.

Not allowed as evidence: Events that appear only in the novels, interviews with actors or writers, fan theories, and modern criminal law.

## 5. Requirements the application must meet

Each requirement has an ID and a gate that checks it (see `spec/protocol.md`, section 6).

- **CS-1** Every agent receives the full charge sheet, sections 1 to 4, word for word, from `spec/charge-sheet.json`.
- **CS-2** All 4 advocates receive the same charge sheet and nothing from each other.
- **CS-3** A verdict is exactly `JUSTIFIED` or `NOT JUSTIFIED`. Any other value fails the run for that judge.
- **CS-4** Every advocate point and every judge reason cites at least one fact ID (F1 to F8).
- **CS-5** A prediction or a "what if" is labeled as a guess in the text (rule R2, R3).
- **CS-6** The charge sheet version is written into every protocol, so a ruling can be traced to the text it judged.

## 6. Out of scope for the charge sheet

- Other cases. The format allows them later, but only TRB-JS-001 is built.
- Any ruling on whether Daenerys was good or evil in general.
- Real-world criminal law.
