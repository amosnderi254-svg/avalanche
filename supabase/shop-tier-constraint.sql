-- Migration: allow the finalised shop tiers (free / growth / pro)
-- Run once in the Supabase SQL Editor. Safe to re-run.
--
-- Only needed if an older tier CHECK constraint exists on seller_profiles
-- (the original PRD draft used 'starter'). If onboarding a Growth shop fails with a
-- "violates check constraint" error, this fixes it. 'starter' stays allowed so
-- legacy rows keep saving.

ALTER TABLE seller_profiles
  DROP CONSTRAINT IF EXISTS seller_profiles_subscription_tier_check;

ALTER TABLE seller_profiles
  ADD CONSTRAINT seller_profiles_subscription_tier_check
  CHECK (subscription_tier IN ('free', 'growth', 'pro', 'starter'));
