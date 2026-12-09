-- ============================================================================
-- Lead Engine base schema. Run once in the Supabase SQL editor.
-- Idempotent: if you already created the leads table from the earlier chat
-- snippet this does nothing destructive.
-- ============================================================================

do $$ begin
  create type lead_status as enum ('new','contacted','follow_up_1','follow_up_2','converted','dead');
exception when duplicate_object then null; end $$;

do $$ begin
  create type lead_icp as enum ('parent','kiosk');
exception when duplicate_object then null; end $$;

create table if not exists leads (
  id                 uuid primary key default gen_random_uuid(),
  name               text not null,
  phone              text,
  email              text,
  icp_type           lead_icp not null,
  source             text not null default 'other',
  status             lead_status not null default 'new',
  notes              text,
  location           text,
  follow_up_count    integer not null default 0,
  next_follow_up_at  timestamptz,
  last_contacted_at  timestamptz,
  converted_at       timestamptz,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

create index if not exists leads_status_idx    on leads (status);
create index if not exists leads_follow_up_idx on leads (next_follow_up_at);

alter table leads enable row level security;
