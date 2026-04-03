-- MailMind Database Schema
-- Run this in your Supabase SQL Editor:
-- https://supabase.com → your project → SQL Editor → New query → paste this → Run

-- Users table
CREATE TABLE IF NOT EXISTS users (
  id                    UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  email                 TEXT UNIQUE NOT NULL,
  password_hash         TEXT NOT NULL,

  -- Subscription fields (updated by Stripe webhooks)
  is_subscribed         BOOLEAN DEFAULT FALSE,
  subscription_status   TEXT DEFAULT 'inactive',
  -- possible values: 'inactive', 'active', 'past_due', 'cancelling', 'cancelled'

  -- Stripe IDs
  stripe_customer_id    TEXT UNIQUE,
  stripe_subscription_id TEXT,

  -- Usage tracking (for free tier limits)
  usage_count           INTEGER DEFAULT 0,
  usage_reset_at        TIMESTAMPTZ,

  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

-- Auto-update updated_at on row changes
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER users_updated_at
  BEFORE UPDATE ON users
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_stripe_customer ON users(stripe_customer_id);

-- Row Level Security (optional but recommended)
ALTER TABLE users ENABLE ROW LEVEL SECURITY;

-- Allow service role full access (your backend uses the service role key)
CREATE POLICY "Service role full access"
  ON users FOR ALL
  USING (true)
  WITH CHECK (true);
