-- Tribunal database. Run once in the Supabase SQL editor.
-- Only the server's secret key can reach these tables: row level security is on with no policies.

create table public.runs (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'running' check (status in ('running', 'complete', 'incomplete')),
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table public.calls (
  run_id uuid not null references public.runs (id),
  role_id text not null,
  status text not null default 'running' check (status in ('running', 'complete', 'failed')),
  model text not null,
  prompt_version integer not null,
  charge_sheet_version text not null,
  input jsonb not null, -- the exact messages sent to the model (ISO-4)
  output text,
  failure_reason text,
  prompt_tokens integer,
  completion_tokens integer,
  total_tokens integer,
  cost_usd numeric,
  latency_ms integer,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  primary key (run_id, role_id) -- one call per agent in a run
);

alter table public.runs enable row level security;
alter table public.calls enable row level security;

revoke all on public.runs, public.calls from anon, authenticated;
grant select, insert, update on public.runs, public.calls to service_role;
