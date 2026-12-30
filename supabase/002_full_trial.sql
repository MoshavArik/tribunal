-- Session 3: a run keeps its plan, its protocol and its budget; a call keeps all its attempts.
-- Run once in the Supabase SQL editor, after schema.sql.

alter table public.runs
  add column case_id text,
  add column charge_sheet_version text,
  add column roles jsonb not null default '{}', -- model and prompt version of each role, fixed at the start
  add column protocol jsonb,
  add column budget jsonb;

alter table public.calls
  add column attempts jsonb not null default '[]'; -- every request to the model, rejected answers included
