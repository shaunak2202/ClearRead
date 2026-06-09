-- usage table: one row per (user, month)
-- user_id is Google's `sub` (numeric string), not a Supabase UUID
CREATE TABLE IF NOT EXISTS usage (
  user_id    TEXT    NOT NULL,
  year_month TEXT    NOT NULL,          -- e.g. "2026-05"
  count      INT     NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, year_month)
);

ALTER TABLE usage ENABLE ROW LEVEL SECURITY;

-- Users can read their own usage (for future client-side display)
CREATE POLICY "users_read_own_usage" ON usage
  FOR SELECT USING (auth.uid() = user_id);

-- Service role bypasses RLS for writes — no extra policy needed

-- Atomic increment: avoids read-then-write race conditions
CREATE OR REPLACE FUNCTION increment_usage(p_user_id UUID, p_year_month TEXT)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
AS $$
  INSERT INTO usage (user_id, year_month, count)
  VALUES (p_user_id, p_year_month, 1)
  ON CONFLICT (user_id, year_month)
  DO UPDATE SET count = usage.count + 1;
$$;


-- user_plans table: one row per user, defaults to free
CREATE TABLE IF NOT EXISTS user_plans (
  user_id    UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  plan       TEXT        NOT NULL DEFAULT 'free',   -- 'free' | 'pro'
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE user_plans ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users_read_own_plan" ON user_plans
  FOR SELECT USING (auth.uid() = user_id);
