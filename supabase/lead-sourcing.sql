-- ============================================================================
-- Lead Sourcing Engine migration (run once in the Supabase SQL editor).
-- Safe to re-run: everything is IF NOT EXISTS / idempotent.
--
-- Design notes
--  * lead_prospects is deliberately SEPARATE from leads. The daily
--    lead-followups cron (Twilio WhatsApp / email) only reads leads, so a
--    sourced prospect is never auto-messaged. A prospect becomes a lead only
--    after the business has replied and agreed to hear more (convert step).
--  * Search results are NOT stored. A row is written only when the admin
--    chooses to shortlist a result. Google allows long-term storage of the
--    place_id only; name/phone/address stored here are the admin's own
--    working record of a business they decided to contact.
--  * status 'do_not_contact' is the suppression list. Search results flag
--    any phone or place_id that is on it, and the UI hides outreach for them.
-- ============================================================================

create table if not exists lead_prospects (
  id              uuid primary key default gen_random_uuid(),
  place_id        text unique,                 -- Google place id (null for manual entries)
  name            text not null,
  address         text,
  area            text,                        -- the area searched, e.g. "Kilimani, Nairobi"
  phone_e164      text,                        -- 2547XXXXXXXX / 2541XXXXXXXX when a valid mobile
  phone_raw       text,                        -- as returned by the source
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
  lead_id         uuid,                        -- set when converted
  contacted_at    timestamptz,
  replied_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index if not exists lead_prospects_status_idx on lead_prospects (status);
create index if not exists lead_prospects_phone_idx  on lead_prospects (phone_e164);
create index if not exists lead_prospects_score_idx  on lead_prospects (fit_score desc);

-- Server-only table: service role bypasses RLS, no public policies.
alter table lead_prospects enable row level security;

-- Link a converted lead back to where it came from, and record consent.
alter table leads add column if not exists place_id     text;
alter table leads add column if not exists consent_note text;
