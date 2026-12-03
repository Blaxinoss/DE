ALTER TABLE public.voice_sessions
ADD COLUMN review_json JSONB,
ADD COLUMN review_model TEXT,
ADD COLUMN reviewed_at TIMESTAMPTZ;

ALTER TABLE public.voice_sessions
ADD CONSTRAINT voice_sessions_review_json_object_check
CHECK (review_json IS NULL OR JSONB_TYPEOF(review_json) = 'object');

CREATE OR REPLACE FUNCTION public.get_voice_session_review_source(
  p_session_id UUID
)
RETURNS TABLE (
  language TEXT,
  transcript_json JSONB,
  review_json JSONB
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT
    session.language,
    session.transcript_json,
    session.review_json
  FROM public.voice_sessions AS session
  WHERE session.id = p_session_id
    AND session.user_id = (SELECT auth.uid())
    AND session.status = 'completed';
$$;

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

  IF p_model IS NULL OR CHAR_LENGTH(TRIM(p_model)) NOT BETWEEN 1 AND 100 THEN
    RAISE EXCEPTION 'Voice session review model is invalid';
  END IF;

  UPDATE public.voice_sessions AS session
  SET
    review_json = COALESCE(session.review_json, p_review_json),
    review_model = CASE
      WHEN session.review_json IS NULL THEN TRIM(p_model)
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

REVOKE ALL ON FUNCTION public.get_voice_session_review_source(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.save_voice_session_review(UUID, JSONB, TEXT) FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.get_voice_session_review_source(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.save_voice_session_review(UUID, JSONB, TEXT) TO authenticated;
