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
