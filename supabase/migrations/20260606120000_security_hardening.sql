-- =====================================================================
-- Security hardening
--  1. Fix the silent "Clear History" bug: chat_messages had no user
--     DELETE policy, so client deletes affected 0 rows.
--  2. Per-user rate limiting for the edge functions, so the public anon
--     key (shipped in the browser bundle) can no longer be used to burn
--     the paid AI key without bound.
-- =====================================================================

-- 1. Let users delete their own chat messages (Clear History)
CREATE POLICY "Users can delete their own messages"
  ON public.chat_messages FOR DELETE
  USING (auth.uid() = user_id);

-- 2. Rate limiting -------------------------------------------------------
CREATE TABLE public.rate_limits (
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  bucket TEXT NOT NULL,
  window_start TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, bucket)
);

-- RLS on, with NO policies: the table is only ever touched by the
-- SECURITY DEFINER function below. Direct client access is denied.
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;

-- Atomic check-and-increment for a fixed window. Uses auth.uid() from the
-- caller's JWT (not a passed-in id) so it cannot be spoofed. Returns TRUE
-- when the request is within the limit, FALSE when it should be blocked.
CREATE OR REPLACE FUNCTION public.check_rate_limit(
  _bucket TEXT,
  _max INTEGER,
  _window_seconds INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid UUID := auth.uid();
  cur public.rate_limits%ROWTYPE;
  now_ts TIMESTAMP WITH TIME ZONE := now();
BEGIN
  IF uid IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT * INTO cur
  FROM public.rate_limits
  WHERE user_id = uid AND bucket = _bucket
  FOR UPDATE;

  IF NOT FOUND THEN
    INSERT INTO public.rate_limits (user_id, bucket, window_start, count)
    VALUES (uid, _bucket, now_ts, 1);
    RETURN TRUE;
  END IF;

  -- Window expired -> reset.
  IF now_ts - cur.window_start >= make_interval(secs => _window_seconds) THEN
    UPDATE public.rate_limits
    SET window_start = now_ts, count = 1
    WHERE user_id = uid AND bucket = _bucket;
    RETURN TRUE;
  END IF;

  IF cur.count >= _max THEN
    RETURN FALSE;
  END IF;

  UPDATE public.rate_limits
  SET count = cur.count + 1
  WHERE user_id = uid AND bucket = _bucket;
  RETURN TRUE;
END;
$$;

GRANT EXECUTE ON FUNCTION public.check_rate_limit(TEXT, INTEGER, INTEGER) TO authenticated;
