-- Migration: M-Pesa STK push payment tracking
-- Run once in the Supabase SQL Editor BEFORE deploying the STK push update.
--
-- Flow: seller taps "Send prompt" -> row inserted as 'pending' ->
-- Safaricom callback flips it to 'paid' (with receipt) or 'failed'/'cancelled' ->
-- POST /api/listings checks the row is paid and unused, then marks it consumed.

CREATE TABLE IF NOT EXISTS mpesa_payments (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  checkout_request_id TEXT NOT NULL UNIQUE,
  merchant_request_id TEXT,
  phone               TEXT NOT NULL,
  amount              INTEGER NOT NULL,
  status              TEXT NOT NULL DEFAULT 'pending'
                        CHECK (status IN ('pending','paid','failed','cancelled')),
  mpesa_receipt       TEXT,
  result_code         INTEGER,
  result_desc         TEXT,
  listing_id          UUID,            -- set once the payment is used for a listing
  consumed_at         TIMESTAMPTZ,
  paid_at             TIMESTAMPTZ,
  last_queried_at     TIMESTAMPTZ,     -- last time we asked Safaricom directly
  created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mpesa_payments_status  ON mpesa_payments (status);
CREATE INDEX IF NOT EXISTS idx_mpesa_payments_created ON mpesa_payments (created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_mpesa_payments_receipt
  ON mpesa_payments (mpesa_receipt) WHERE mpesa_receipt IS NOT NULL;

-- Server-only table: RLS on with no public policies (service role bypasses RLS)
ALTER TABLE mpesa_payments ENABLE ROW LEVEL SECURITY;
