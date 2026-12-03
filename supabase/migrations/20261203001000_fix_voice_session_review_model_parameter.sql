CREATE OR REPLACE FUNCTION public.save_voice_session_review(
  p_session_id UUID,
  p_review_json JSONB,
  p_review_model TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  saved_review JSONB;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_review_json IS NULL OR JSONB_TYPEOF(p_review_json) <> 'object' THEN
    RAISE EXCEPTION 'Voice session review must be a JSON object';
  END IF;

  IF p_review_model IS NULL OR CHAR_LENGTH(TRIM(p_review_model)) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Voice session review model is invalid';
  END IF;

  UPDATE public.voice_sessions AS session
  SET
    review_json = COALESCE(session.review_json, p_review_json),
    review_model = CASE
      WHEN session.review_json IS NULL THEN TRIM(p_review_model)
      ELSE session.review_model
    END,
    reviewed_at = CASE
      WHEN session.review_json IS NULL THEN NOW()
      ELSE session.reviewed_at
    END,
    updated_at = NOW()
  WHERE session.id = p_session_id
    AND session.user_id = (SELECT auth.uid())
    AND session.status = 'completed'
  RETURNING session.review_json INTO saved_review;

  IF saved_review IS NULL THEN
    RAISE EXCEPTION 'Completed voice session not found';
  END IF;

  RETURN saved_review;
END;
$$;
