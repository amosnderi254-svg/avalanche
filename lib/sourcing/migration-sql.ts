// The one-time database setup for Find Prospects. Shown in the admin UI (with a Copy
// button, so it can be pasted into the Supabase SQL editor from a phone) and kept
// identical to supabase/lead-sourcing.sql. Safe to run more than once.
export const MIGRATION_SQL = `-- MyTinyverse Lead Engine: one-time setup (safe to re-run)

-- 1. Leads base table (does nothing if you already have it)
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

-- 2. Prospects: businesses you shortlisted. Separate from leads so the
--    follow-up cron never auto-messages someone who has not replied.
create table if not exists lead_prospects (
  id              uuid primary key default gen_random_uuid(),
  place_id        text unique,
  name            text not null,
  address         text,
  area            text,
  phone_e164      text,
  phone_raw       text,
  phone_type      text check (phone_type in ('mobile','landline','unknown')),
  website         text,
  maps_url        text,
  lat             double precision,
  lng             double precision,
  rating          numeric(2,1),
  review_count    integer,
  business_status text,
  fit_score       integer not null default 0,
  fit_reasons     text[] not null default '{}',
  status          text not null default 'shortlisted'
                  check (status in ('shortlisted','contacted','replied','skipped','converted','do_not_contact')),
  notes           text,
  lead_id         uuid,
  contacted_at    timestamptz,
  replied_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index if not exists lead_prospects_status_idx on lead_prospects (status);
create index if not exists lead_prospects_phone_idx  on lead_prospects (phone_e164);
create index if not exists lead_prospects_score_idx  on lead_prospects (fit_score desc);
alter table lead_prospects enable row level security;

-- 3. Link converted leads back to their source and record consent
alter table leads add column if not exists place_id     text;
alter table leads add column if not exists consent_note text;

-- 4. Make the API see the new tables immediately
notify pgrst, 'reload schema';
`;
