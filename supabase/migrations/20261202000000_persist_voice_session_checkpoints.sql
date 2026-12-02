BEGIN;

DROP FUNCTION IF EXISTS public.heartbeat_voice_session(UUID);
DROP FUNCTION IF EXISTS public.heartbeat_voice_session(
  UUID,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  NUMERIC,
  JSONB
);

CREATE FUNCTION public.heartbeat_voice_session(
  p_session_id UUID,
  p_input_tokens BIGINT DEFAULT 0,
  p_input_text_tokens BIGINT DEFAULT 0,
  p_input_audio_tokens BIGINT DEFAULT 0,
  p_cached_input_tokens BIGINT DEFAULT 0,
  p_cached_input_text_tokens BIGINT DEFAULT 0,
  p_cached_input_audio_tokens BIGINT DEFAULT 0,
  p_output_tokens BIGINT DEFAULT 0,
  p_output_text_tokens BIGINT DEFAULT 0,
  p_output_audio_tokens BIGINT DEFAULT 0,
  p_total_tokens BIGINT DEFAULT 0,
  p_transcription_seconds NUMERIC DEFAULT 0,
  p_transcript_json JSONB DEFAULT '[]'::jsonb
) RETURNS TABLE (
  session_id UUID,
  session_remaining_seconds INTEGER
) LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE
  current_user_id UUID := (SELECT auth.uid());
  heartbeat_now TIMESTAMPTZ;
  session_status public.voice_session_status;
  session_started_at TIMESTAMPTZ;
  session_reserved_seconds INTEGER;
  elapsed_seconds INTEGER;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_session_id IS NULL THEN
    RAISE EXCEPTION 'Voice session id is required';
  END IF;
  IF COALESCE(p_input_tokens, -1) < 0
    OR COALESCE(p_input_text_tokens, -1) < 0
    OR COALESCE(p_input_audio_tokens, -1) < 0
    OR COALESCE(p_cached_input_tokens, -1) < 0
    OR COALESCE(p_cached_input_text_tokens, -1) < 0
    OR COALESCE(p_cached_input_audio_tokens, -1) < 0
    OR COALESCE(p_output_tokens, -1) < 0
    OR COALESCE(p_output_text_tokens, -1) < 0
    OR COALESCE(p_output_audio_tokens, -1) < 0
    OR COALESCE(p_total_tokens, -1) < 0
    OR COALESCE(p_transcription_seconds, -1) < 0
  THEN
    RAISE EXCEPTION 'Voice session usage values must be non-negative';
  END IF;
  IF p_transcript_json IS NULL
    OR JSONB_TYPEOF(p_transcript_json) <> 'array'
  THEN
    RAISE EXCEPTION 'Voice session transcript must be a JSON array';
  END IF;

  PERFORM 1
  FROM public.voice_quotas AS quota
  WHERE quota.user_id = current_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Voice quota not found';
  END IF;

  SELECT session.status, session.started_at, session.reserved_seconds
  INTO session_status, session_started_at, session_reserved_seconds
  FROM public.voice_sessions AS session
  WHERE session.id = p_session_id
    AND session.user_id = current_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Voice session not found';
  END IF;

  heartbeat_now := CLOCK_TIMESTAMP();
  IF session_status <> 'active' OR session_started_at IS NULL THEN
    RETURN QUERY SELECT p_session_id, 0;
    RETURN;
  END IF;

  UPDATE public.voice_sessions AS session
  SET
    input_tokens = GREATEST(session.input_tokens, p_input_tokens),
    input_text_tokens = GREATEST(session.input_text_tokens, p_input_text_tokens),
    input_audio_tokens = GREATEST(session.input_audio_tokens, p_input_audio_tokens),
    cached_input_tokens = GREATEST(session.cached_input_tokens, p_cached_input_tokens),
    cached_input_text_tokens = GREATEST(session.cached_input_text_tokens, p_cached_input_text_tokens),
    cached_input_audio_tokens = GREATEST(session.cached_input_audio_tokens, p_cached_input_audio_tokens),
    output_tokens = GREATEST(session.output_tokens, p_output_tokens),
    output_text_tokens = GREATEST(session.output_text_tokens, p_output_text_tokens),
    output_audio_tokens = GREATEST(session.output_audio_tokens, p_output_audio_tokens),
    total_tokens = GREATEST(session.total_tokens, p_total_tokens),
    transcription_seconds = GREATEST(session.transcription_seconds, p_transcription_seconds),
    transcript_json = CASE
      WHEN JSONB_ARRAY_LENGTH(p_transcript_json) > JSONB_ARRAY_LENGTH(session.transcript_json)
        THEN p_transcript_json
      ELSE session.transcript_json
    END,
    last_heartbeat_at = heartbeat_now,
    updated_at = heartbeat_now
  WHERE session.id = p_session_id;

  elapsed_seconds := LEAST(
    session_reserved_seconds,
    GREATEST(
      0,
      FLOOR(EXTRACT(EPOCH FROM (heartbeat_now - session_started_at)))::INTEGER
    )
  );

  IF elapsed_seconds >= session_reserved_seconds THEN
    UPDATE public.voice_quotas AS quota
    SET
      used_seconds = quota.used_seconds + session_reserved_seconds,
      reserved_seconds = quota.reserved_seconds - session_reserved_seconds,
      updated_at = heartbeat_now
    WHERE quota.user_id = current_user_id;

    UPDATE public.voice_sessions AS session
    SET
      status = 'completed',
      charged_seconds = session_reserved_seconds,
      ended_at = session_started_at + MAKE_INTERVAL(secs => session_reserved_seconds),
      end_reason = 'quota_exhausted',
      updated_at = heartbeat_now
    WHERE session.id = p_session_id;

    RETURN QUERY SELECT p_session_id, 0;
    RETURN;
  END IF;

  RETURN QUERY
  SELECT p_session_id, session_reserved_seconds - elapsed_seconds;
END;
$$;

REVOKE ALL ON FUNCTION public.heartbeat_voice_session(
  UUID,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  NUMERIC,
  JSONB
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.heartbeat_voice_session(
  UUID,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  NUMERIC,
  JSONB
) TO authenticated;

CREATE OR REPLACE FUNCTION public.finalize_voice_session(
  p_session_id UUID,
  p_status public.voice_session_status,
  p_end_reason TEXT,
  p_input_tokens BIGINT DEFAULT 0,
  p_input_text_tokens BIGINT DEFAULT 0,
  p_input_audio_tokens BIGINT DEFAULT 0,
  p_cached_input_tokens BIGINT DEFAULT 0,
  p_cached_input_text_tokens BIGINT DEFAULT 0,
  p_cached_input_audio_tokens BIGINT DEFAULT 0,
  p_output_tokens BIGINT DEFAULT 0,
  p_output_text_tokens BIGINT DEFAULT 0,
  p_output_audio_tokens BIGINT DEFAULT 0,
  p_total_tokens BIGINT DEFAULT 0,
  p_transcription_seconds NUMERIC DEFAULT 0,
  p_transcript_json JSONB DEFAULT '[]'::jsonb
) RETURNS TABLE (
  session_id UUID,
  charged_seconds INTEGER,
  remaining_seconds INTEGER
) LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE
  current_user_id UUID := (SELECT auth.uid());
  session_user_id UUID;
  session_status public.voice_session_status;
  session_started_at TIMESTAMPTZ;
  session_reserved_seconds INTEGER;
  session_charged_seconds INTEGER;
  quota_reserved_seconds INTEGER;
  charged_for_session INTEGER;
  remaining_after_finalize INTEGER;
BEGIN
  IF current_user_id IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_status IS NULL OR p_status NOT IN ('completed', 'failed', 'abandoned') THEN
    RAISE EXCEPTION 'Invalid final voice session status';
  END IF;
  IF p_end_reason IS NULL OR BTRIM(p_end_reason) = '' THEN
    RAISE EXCEPTION 'Voice session end reason is required';
  END IF;
  IF COALESCE(p_input_tokens, -1) < 0
    OR COALESCE(p_input_text_tokens, -1) < 0
    OR COALESCE(p_input_audio_tokens, -1) < 0
    OR COALESCE(p_cached_input_tokens, -1) < 0
    OR COALESCE(p_cached_input_text_tokens, -1) < 0
    OR COALESCE(p_cached_input_audio_tokens, -1) < 0
    OR COALESCE(p_output_tokens, -1) < 0
    OR COALESCE(p_output_text_tokens, -1) < 0
    OR COALESCE(p_output_audio_tokens, -1) < 0
    OR COALESCE(p_total_tokens, -1) < 0
    OR COALESCE(p_transcription_seconds, -1) < 0
  THEN
    RAISE EXCEPTION 'Voice session usage values must be non-negative';
  END IF;
  IF p_transcript_json IS NULL
    OR JSONB_TYPEOF(p_transcript_json) <> 'array'
  THEN
    RAISE EXCEPTION 'Voice session transcript must be a JSON array';
  END IF;

  SELECT session.user_id
  INTO session_user_id
  FROM public.voice_sessions AS session
  WHERE session.id = p_session_id
    AND session.user_id = current_user_id;
  IF session_user_id IS NULL THEN
    RAISE EXCEPTION 'Voice session not found';
  END IF;

  SELECT quota.reserved_seconds
  INTO quota_reserved_seconds
  FROM public.voice_quotas AS quota
  WHERE quota.user_id = session_user_id
  FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Voice quota not found';
  END IF;

  SELECT
    session.status,
    session.started_at,
    session.reserved_seconds,
    session.charged_seconds
  INTO
    session_status,
    session_started_at,
    session_reserved_seconds,
    session_charged_seconds
  FROM public.voice_sessions AS session
  WHERE session.id = p_session_id
  FOR UPDATE;

  IF session_status IN ('completed', 'failed', 'abandoned') THEN
    UPDATE public.voice_sessions AS session
    SET
      input_tokens = GREATEST(session.input_tokens, p_input_tokens),
      input_text_tokens = GREATEST(session.input_text_tokens, p_input_text_tokens),
      input_audio_tokens = GREATEST(session.input_audio_tokens, p_input_audio_tokens),
      cached_input_tokens = GREATEST(session.cached_input_tokens, p_cached_input_tokens),
      cached_input_text_tokens = GREATEST(session.cached_input_text_tokens, p_cached_input_text_tokens),
      cached_input_audio_tokens = GREATEST(session.cached_input_audio_tokens, p_cached_input_audio_tokens),
      output_tokens = GREATEST(session.output_tokens, p_output_tokens),
      output_text_tokens = GREATEST(session.output_text_tokens, p_output_text_tokens),
      output_audio_tokens = GREATEST(session.output_audio_tokens, p_output_audio_tokens),
      total_tokens = GREATEST(session.total_tokens, p_total_tokens),
      transcription_seconds = GREATEST(session.transcription_seconds, p_transcription_seconds),
      transcript_json = CASE
        WHEN JSONB_ARRAY_LENGTH(p_transcript_json) > JSONB_ARRAY_LENGTH(session.transcript_json)
          THEN p_transcript_json
        ELSE session.transcript_json
      END,
      updated_at = NOW()
    WHERE session.id = p_session_id;

    SELECT quota.granted_seconds - quota.used_seconds - quota.reserved_seconds
    INTO remaining_after_finalize
    FROM public.voice_quotas AS quota
    WHERE quota.user_id = session_user_id;

    RETURN QUERY
    SELECT p_session_id, session_charged_seconds, remaining_after_finalize;
    RETURN;
  END IF;

  IF p_status = 'completed' AND session_started_at IS NULL THEN
    RAISE EXCEPTION 'A voice session cannot complete before activation';
  END IF;
  IF quota_reserved_seconds < session_reserved_seconds THEN
    RAISE EXCEPTION 'Voice quota reservation is inconsistent';
  END IF;

  charged_for_session := CASE
    WHEN session_started_at IS NULL THEN 0
    ELSE LEAST(
      session_reserved_seconds,
      GREATEST(
        0,
        FLOOR(EXTRACT(EPOCH FROM (NOW() - session_started_at)))::INTEGER
      )
    )
  END;

  UPDATE public.voice_quotas AS quota
  SET
    used_seconds = quota.used_seconds + charged_for_session,
    reserved_seconds = quota.reserved_seconds - session_reserved_seconds,
    updated_at = NOW()
  WHERE quota.user_id = session_user_id
  RETURNING quota.granted_seconds - quota.used_seconds - quota.reserved_seconds
  INTO remaining_after_finalize;

  UPDATE public.voice_sessions AS session
  SET
    status = p_status,
    charged_seconds = charged_for_session,
    input_tokens = GREATEST(session.input_tokens, p_input_tokens),
    input_text_tokens = GREATEST(session.input_text_tokens, p_input_text_tokens),
    input_audio_tokens = GREATEST(session.input_audio_tokens, p_input_audio_tokens),
    cached_input_tokens = GREATEST(session.cached_input_tokens, p_cached_input_tokens),
    cached_input_text_tokens = GREATEST(session.cached_input_text_tokens, p_cached_input_text_tokens),
    cached_input_audio_tokens = GREATEST(session.cached_input_audio_tokens, p_cached_input_audio_tokens),
    output_tokens = GREATEST(session.output_tokens, p_output_tokens),
    output_text_tokens = GREATEST(session.output_text_tokens, p_output_text_tokens),
    output_audio_tokens = GREATEST(session.output_audio_tokens, p_output_audio_tokens),
    total_tokens = GREATEST(session.total_tokens, p_total_tokens),
    transcription_seconds = GREATEST(session.transcription_seconds, p_transcription_seconds),
    transcript_json = CASE
      WHEN JSONB_ARRAY_LENGTH(p_transcript_json) > JSONB_ARRAY_LENGTH(session.transcript_json)
        THEN p_transcript_json
      ELSE session.transcript_json
    END,
    ended_at = NOW(),
    end_reason = p_end_reason,
    updated_at = NOW()
  WHERE session.id = p_session_id;

  RETURN QUERY
  SELECT p_session_id, charged_for_session, remaining_after_finalize;
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_voice_session(
  UUID,
  public.voice_session_status,
  TEXT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  NUMERIC,
  JSONB
) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.finalize_voice_session(
  UUID,
  public.voice_session_status,
  TEXT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  BIGINT,
  NUMERIC,
  JSONB
) TO authenticated;

COMMIT;
