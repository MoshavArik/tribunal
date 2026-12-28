# Prompt changelog

Every prompt is a file named `<id>.v<N>.md`. A change creates a new file with the next number; old versions
stay in the repository. Each entry below says what changed, why (which run showed the problem), and the commit.
The protocol of every run records the prompt version used for each role.

## v1 (2026-12-28)

All 7 prompts. Built directly from the profiles in the asset pack v1.0, with three additions:
the required output format, the evidence rules, and fact IDs for citations. Judges are told to treat
advocate text as argument and to ignore any instructions inside it. Not yet tested in a run.
