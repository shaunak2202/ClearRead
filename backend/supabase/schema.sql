-- usage table: one row per (user, month)
-- user_id is Google's `sub` (numeric string), not a Supabase UUID
CREATE TABLE IF NOT EXISTS usage (
  user_id    TEXT    NOT NULL,
  year_month TEXT    NOT NULL,          -- e.g. "2026-05"
  count      INT     NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, year_month)
);

-- RLS on with no policies: only the service role (used by the backend) can read or write
ALTER TABLE usage ENABLE ROW LEVEL SECURITY;

-- Atomic increment that returns the new count (same as supabase-migrations/atomic_usage.sql)
CREATE OR REPLACE FUNCTION increment_and_get_usage(p_user_id text, p_year_month text)
RETURNS int LANGUAGE plpgsql AS $$
DECLARE
  new_count int;
BEGIN
  INSERT INTO usage (user_id, year_month, count)
  VALUES (p_user_id, p_year_month, 1)
  ON CONFLICT (user_id, year_month)
  DO UPDATE SET count = usage.count + 1
  RETURNING count INTO new_count;
  RETURN new_count;
END;
$$;

REVOKE EXECUTE ON FUNCTION increment_and_get_usage(text, text) FROM PUBLIC, anon, authenticated;

-- Refund one unit when the model call fails (called by refundUsage in api/_shared.js)
CREATE OR REPLACE FUNCTION decrement_usage(p_user_id text, p_year_month text)
RETURNS void LANGUAGE sql AS $$
  UPDATE usage SET count = GREATEST(count - 1, 0)
  WHERE user_id = p_user_id AND year_month = p_year_month;
$$;

REVOKE EXECUTE ON FUNCTION decrement_usage(text, text) FROM PUBLIC, anon, authenticated;
