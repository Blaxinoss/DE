CREATE TABLE public.voice_quotas (
  user_id UUID PRIMARY KEY DEFAULT auth.uid () REFERENCES auth.users (id) ON DELETE CASCADE,
  granted_seconds INTEGER NOT NULL DEFAULT 300 CHECK (granted_seconds >= 0),
  used_seconds INTEGER NOT NULL DEFAULT 0 CHECK (used_seconds >= 0),
  reserved_seconds INTEGER NOT NULL DEFAULT 0 CHECK (reserved_seconds >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    used_seconds + reserved_seconds <= granted_seconds
  )
);
ALTER TABLE public.voice_quotas ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.voice_quotas
FROM anon,
  authenticated;
CREATE OR REPLACE FUNCTION public.get_remaining_seconds() RETURNS INTEGER LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE current_user_id UUID := (
    SELECT auth.uid()
  );
remaining_seconds INTEGER;
BEGIN IF current_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required';
END IF;
INSERT INTO public.voice_quotas (user_id)
VALUES (current_user_id) ON CONFLICT (user_id) DO NOTHING;
SELECT granted_seconds - used_seconds - reserved_seconds INTO remaining_seconds
FROM public.voice_quotas
WHERE user_id = current_user_id;
RETURN remaining_seconds;
END;
$$;
REVOKE ALL ON FUNCTION public.get_remaining_seconds ()
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_remaining_seconds () TO authenticated;
CREATE TYPE public.voice_session_status AS ENUM (
  'created',
  'active',
  'completed',
  'failed',
  'abandoned'
);
CREATE TABLE public.voice_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  provider_session_id TEXT UNIQUE,
  status public.voice_session_status NOT NULL DEFAULT 'created',
  model TEXT,
  voice TEXT,
  language TEXT NOT NULL DEFAULT 'de' CHECK (language IN ('de', 'en')),
  reserved_seconds INTEGER NOT NULL DEFAULT 0 CHECK (reserved_seconds >= 0),
  charged_seconds INTEGER NOT NULL DEFAULT 0 CHECK (charged_seconds >= 0),
  input_tokens BIGINT NOT NULL DEFAULT 0 CHECK (input_tokens >= 0),
  input_text_tokens BIGINT NOT NULL DEFAULT 0 CHECK (input_text_tokens >= 0),
  input_audio_tokens BIGINT NOT NULL DEFAULT 0 CHECK (input_audio_tokens >= 0),
  cached_input_tokens BIGINT NOT NULL DEFAULT 0 CHECK (cached_input_tokens >= 0),
  cached_input_text_tokens BIGINT NOT NULL DEFAULT 0 CHECK (cached_input_text_tokens >= 0),
  cached_input_audio_tokens BIGINT NOT NULL DEFAULT 0 CHECK (cached_input_audio_tokens >= 0),
  output_tokens BIGINT NOT NULL DEFAULT 0 CHECK (output_tokens >= 0),
  output_text_tokens BIGINT NOT NULL DEFAULT 0 CHECK (output_text_tokens >= 0),
  output_audio_tokens BIGINT NOT NULL DEFAULT 0 CHECK (output_audio_tokens >= 0),
  total_tokens BIGINT NOT NULL DEFAULT 0 CHECK (total_tokens >= 0),
  transcription_model TEXT,
  transcription_seconds NUMERIC(12, 3) NOT NULL DEFAULT 0 CHECK (transcription_seconds >= 0),
  transcript_json JSONB NOT NULL DEFAULT '[]'::jsonb CHECK (JSONB_TYPEOF(transcript_json) = 'array'),
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  end_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (charged_seconds <= reserved_seconds),
  CHECK (
    ended_at IS NULL
    OR started_at IS NULL
    OR ended_at >= started_at
  ),
  CHECK (
    (
      status = 'created'
      AND started_at IS NULL
      AND ended_at IS NULL
      AND end_reason IS NULL
    )
    OR (
      status = 'active'
      AND started_at IS NOT NULL
      AND ended_at IS NULL
      AND end_reason IS NULL
    )
    OR (
      status IN ('completed', 'failed', 'abandoned')
      AND ended_at IS NOT NULL
      AND end_reason IS NOT NULL
    )
  )
);
ALTER TABLE public.voice_sessions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.voice_sessions
FROM anon,
  authenticated;
CREATE INDEX voice_sessions_user_created_idx ON public.voice_sessions (user_id, created_at DESC);
CREATE UNIQUE INDEX voice_sessions_one_open_per_user_idx ON public.voice_sessions (user_id)
WHERE status IN ('created', 'active');
CREATE OR REPLACE FUNCTION public.start_voice_session(p_language TEXT) RETURNS TABLE (session_id UUID, reserved_seconds INTEGER) LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE current_user_id UUID := (
    SELECT auth.uid()
  );
available_seconds INTEGER;
created_session_id UUID;
BEGIN IF current_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required';
END IF;
IF p_language IS NULL
OR p_language NOT IN ('de', 'en') THEN RAISE EXCEPTION 'Unsupported learning language';
END IF;
INSERT INTO public.voice_quotas (user_id)
VALUES (current_user_id) ON CONFLICT (user_id) DO NOTHING;
SELECT quota.granted_seconds - quota.used_seconds - quota.reserved_seconds INTO available_seconds
FROM public.voice_quotas AS quota
WHERE quota.user_id = current_user_id FOR
UPDATE;
IF EXISTS (
  SELECT 1
  FROM public.voice_sessions AS session
  WHERE session.user_id = current_user_id
    AND session.status IN ('created', 'active')
) THEN RAISE EXCEPTION 'A voice session is already open';
END IF;
IF available_seconds <= 0 THEN RAISE EXCEPTION 'Voice quota exhausted';
END IF;
UPDATE public.voice_quotas AS quota
SET reserved_seconds = quota.reserved_seconds + available_seconds,
  updated_at = NOW()
WHERE quota.user_id = current_user_id;
INSERT INTO public.voice_sessions (
    user_id,
    status,
    language,
    reserved_seconds
  )
VALUES (
    current_user_id,
    'created',
    p_language,
    available_seconds
  )
RETURNING id INTO created_session_id;
RETURN QUERY
SELECT created_session_id,
  available_seconds;
END;
$$;
REVOKE ALL ON FUNCTION public.start_voice_session(TEXT)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.start_voice_session(TEXT) TO authenticated;
CREATE OR REPLACE FUNCTION public.activate_voice_session(
    p_session_id UUID,
    p_provider_session_id TEXT,
    p_model TEXT,
    p_voice TEXT,
    p_transcription_model TEXT DEFAULT NULL
  ) RETURNS TABLE (
    session_id UUID,
    started_at TIMESTAMPTZ,
    reserved_seconds INTEGER
  ) LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE current_user_id UUID := (
    SELECT auth.uid()
  );
session_status public.voice_session_status;
stored_provider_session_id TEXT;
session_started_at TIMESTAMPTZ;
session_reserved_seconds INTEGER;
BEGIN IF current_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required';
END IF;
IF p_session_id IS NULL THEN RAISE EXCEPTION 'Voice session id is required';
END IF;
IF p_provider_session_id IS NULL
OR BTRIM(p_provider_session_id) = '' THEN RAISE EXCEPTION 'Provider session id is required';
END IF;
IF p_model IS NULL
OR BTRIM(p_model) = '' THEN RAISE EXCEPTION 'Voice model is required';
END IF;
IF p_voice IS NULL
OR BTRIM(p_voice) = '' THEN RAISE EXCEPTION 'Voice name is required';
END IF;
IF p_transcription_model IS NOT NULL
AND BTRIM(p_transcription_model) = '' THEN RAISE EXCEPTION 'Transcription model cannot be empty';
END IF;
PERFORM 1
FROM public.voice_quotas AS quota
WHERE quota.user_id = current_user_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Voice quota not found';
END IF;
SELECT session.status,
  session.provider_session_id,
  session.started_at,
  session.reserved_seconds INTO session_status,
  stored_provider_session_id,
  session_started_at,
  session_reserved_seconds
FROM public.voice_sessions AS session
WHERE session.id = p_session_id
  AND session.user_id = current_user_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Voice session not found';
END IF;
IF session_status = 'active' THEN IF stored_provider_session_id IS DISTINCT
FROM p_provider_session_id THEN RAISE EXCEPTION 'Voice session is already active with another provider session';
END IF;
RETURN QUERY
SELECT p_session_id,
  session_started_at,
  session_reserved_seconds;
RETURN;
END IF;
IF session_status <> 'created' THEN RAISE EXCEPTION 'Only a created voice session can be activated';
END IF;
UPDATE public.voice_sessions AS session
SET provider_session_id = p_provider_session_id,
  status = 'active',
  model = p_model,
  voice = p_voice,
  transcription_model = p_transcription_model,
  started_at = NOW(),
  updated_at = NOW()
WHERE session.id = p_session_id
RETURNING session.started_at,
  session.reserved_seconds INTO session_started_at,
  session_reserved_seconds;
RETURN QUERY
SELECT p_session_id,
  session_started_at,
  session_reserved_seconds;
END;
$$;
REVOKE ALL ON FUNCTION public.activate_voice_session(UUID, TEXT, TEXT, TEXT, TEXT)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.activate_voice_session(UUID, TEXT, TEXT, TEXT, TEXT) TO authenticated;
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
DECLARE current_user_id UUID := (
    SELECT auth.uid()
  );
session_user_id UUID;
session_status public.voice_session_status;
session_started_at TIMESTAMPTZ;
session_reserved_seconds INTEGER;
session_charged_seconds INTEGER;
quota_reserved_seconds INTEGER;
charged_for_session INTEGER;
remaining_after_finalize INTEGER;
BEGIN IF current_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required';
END IF;
IF p_status IS NULL
OR p_status NOT IN ('completed', 'failed', 'abandoned') THEN RAISE EXCEPTION 'Invalid final voice session status';
END IF;
IF p_end_reason IS NULL
OR BTRIM(p_end_reason) = '' THEN RAISE EXCEPTION 'Voice session end reason is required';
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
OR COALESCE(p_transcription_seconds, -1) < 0 THEN RAISE EXCEPTION 'Voice session usage values must be non-negative';
END IF;
IF p_transcript_json IS NULL
OR JSONB_TYPEOF(p_transcript_json) <> 'array' THEN RAISE EXCEPTION 'Voice session transcript must be a JSON array';
END IF;
SELECT session.user_id INTO session_user_id
FROM public.voice_sessions AS session
WHERE session.id = p_session_id
  AND session.user_id = current_user_id;
IF session_user_id IS NULL THEN RAISE EXCEPTION 'Voice session not found';
END IF;
SELECT quota.reserved_seconds INTO quota_reserved_seconds
FROM public.voice_quotas AS quota
WHERE quota.user_id = session_user_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Voice quota not found';
END IF;
SELECT session.status,
  session.started_at,
  session.reserved_seconds,
  session.charged_seconds INTO session_status,
  session_started_at,
  session_reserved_seconds,
  session_charged_seconds
FROM public.voice_sessions AS session
WHERE session.id = p_session_id FOR
UPDATE;
IF session_status IN ('completed', 'failed', 'abandoned') THEN
SELECT quota.granted_seconds - quota.used_seconds - quota.reserved_seconds INTO remaining_after_finalize
FROM public.voice_quotas AS quota
WHERE quota.user_id = session_user_id;
RETURN QUERY
SELECT p_session_id,
  session_charged_seconds,
  remaining_after_finalize;
RETURN;
END IF;
IF p_status = 'completed'
AND session_started_at IS NULL THEN RAISE EXCEPTION 'A voice session cannot complete before activation';
END IF;
IF quota_reserved_seconds < session_reserved_seconds THEN RAISE EXCEPTION 'Voice quota reservation is inconsistent';
END IF;
charged_for_session := CASE
  WHEN session_started_at IS NULL THEN 0
  ELSE LEAST(
    session_reserved_seconds,
    GREATEST(
      0,
      FLOOR(
        EXTRACT(
          EPOCH
          FROM (NOW() - session_started_at)
        )
      )::INTEGER
    )
  )
END;
UPDATE public.voice_quotas AS quota
SET used_seconds = quota.used_seconds + charged_for_session,
  reserved_seconds = quota.reserved_seconds - session_reserved_seconds,
  updated_at = NOW()
WHERE quota.user_id = session_user_id
RETURNING quota.granted_seconds - quota.used_seconds - quota.reserved_seconds INTO remaining_after_finalize;
UPDATE public.voice_sessions AS session
SET status = p_status,
  charged_seconds = charged_for_session,
  input_tokens = p_input_tokens,
  input_text_tokens = p_input_text_tokens,
  input_audio_tokens = p_input_audio_tokens,
  cached_input_tokens = p_cached_input_tokens,
  cached_input_text_tokens = p_cached_input_text_tokens,
  cached_input_audio_tokens = p_cached_input_audio_tokens,
  output_tokens = p_output_tokens,
  output_text_tokens = p_output_text_tokens,
  output_audio_tokens = p_output_audio_tokens,
  total_tokens = p_total_tokens,
  transcription_seconds = p_transcription_seconds,
  transcript_json = p_transcript_json,
  ended_at = NOW(),
  end_reason = p_end_reason,
  updated_at = NOW()
WHERE session.id = p_session_id;
RETURN QUERY
SELECT p_session_id,
  charged_for_session,
  remaining_after_finalize;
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
)
FROM PUBLIC;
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
