ALTER TABLE public.voice_sessions
ADD COLUMN last_heartbeat_at TIMESTAMPTZ;
UPDATE public.voice_sessions
SET last_heartbeat_at = COALESCE(started_at, created_at)
WHERE status = 'active';
CREATE INDEX voice_sessions_open_heartbeat_idx ON public.voice_sessions (last_heartbeat_at)
WHERE status IN ('created', 'active');
CREATE OR REPLACE FUNCTION public.recover_stale_voice_session(
    p_user_id UUID,
    p_now TIMESTAMPTZ DEFAULT CLOCK_TIMESTAMP()
  ) RETURNS VOID LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE stale_session_id UUID;
stale_session_status public.voice_session_status;
stale_started_at TIMESTAMPTZ;
stale_created_at TIMESTAMPTZ;
stale_last_heartbeat_at TIMESTAMPTZ;
stale_reserved_seconds INTEGER;
charged_for_session INTEGER;
recovered_ended_at TIMESTAMPTZ;
recovered_end_reason TEXT;
BEGIN IF p_user_id IS NULL THEN RETURN;
END IF;
PERFORM 1
FROM public.voice_quotas AS quota
WHERE quota.user_id = p_user_id FOR
UPDATE;
IF NOT FOUND THEN RETURN;
END IF;
SELECT session.id,
  session.status,
  session.started_at,
  session.created_at,
  session.last_heartbeat_at,
  session.reserved_seconds INTO stale_session_id,
  stale_session_status,
  stale_started_at,
  stale_created_at,
  stale_last_heartbeat_at,
  stale_reserved_seconds
FROM public.voice_sessions AS session
WHERE session.user_id = p_user_id
  AND session.status IN ('created', 'active') FOR
UPDATE;
IF NOT FOUND THEN RETURN;
END IF;
IF stale_session_status = 'created' THEN IF stale_created_at > p_now - INTERVAL '2 minutes' THEN RETURN;
END IF;
charged_for_session := 0;
recovered_ended_at := p_now;
recovered_end_reason := 'setup_timeout_recovered';
ELSE IF stale_started_at IS NULL THEN RAISE EXCEPTION 'Active voice session has no start time';
END IF;
IF stale_started_at + MAKE_INTERVAL(secs => stale_reserved_seconds) <= p_now THEN charged_for_session := stale_reserved_seconds;
recovered_ended_at := stale_started_at + MAKE_INTERVAL(secs => stale_reserved_seconds);
recovered_end_reason := 'quota_timeout_recovered';
ELSIF COALESCE(stale_last_heartbeat_at, stale_started_at) <= p_now - INTERVAL '45 seconds' THEN charged_for_session := LEAST(
  stale_reserved_seconds,
  GREATEST(
    0,
    FLOOR(
      EXTRACT(
        EPOCH
        FROM (
            COALESCE(stale_last_heartbeat_at, stale_started_at) - stale_started_at
          )
      )
    )::INTEGER
  )
);
recovered_ended_at := GREATEST(
  stale_started_at,
  COALESCE(stale_last_heartbeat_at, stale_started_at)
);
recovered_end_reason := 'heartbeat_timeout_recovered';
ELSE RETURN;
END IF;
END IF;
UPDATE public.voice_quotas AS quota
SET used_seconds = quota.used_seconds + charged_for_session,
  reserved_seconds = quota.reserved_seconds - stale_reserved_seconds,
  updated_at = p_now
WHERE quota.user_id = p_user_id;
UPDATE public.voice_sessions AS session
SET status = 'abandoned',
  charged_seconds = charged_for_session,
  ended_at = recovered_ended_at,
  end_reason = recovered_end_reason,
  updated_at = p_now
WHERE session.id = stale_session_id;
END;
$$;
REVOKE ALL ON FUNCTION public.recover_stale_voice_session(UUID, TIMESTAMPTZ)
FROM PUBLIC,
  anon,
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
PERFORM public.recover_stale_voice_session(current_user_id);
SELECT quota.granted_seconds - quota.used_seconds - quota.reserved_seconds INTO remaining_seconds
FROM public.voice_quotas AS quota
WHERE quota.user_id = current_user_id;
RETURN remaining_seconds;
END;
$$;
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
PERFORM public.recover_stale_voice_session(current_user_id);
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
UPDATE public.voice_sessions AS session
SET last_heartbeat_at = NOW(),
  updated_at = NOW()
WHERE session.id = p_session_id;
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
  last_heartbeat_at = NOW(),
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
CREATE OR REPLACE FUNCTION public.heartbeat_voice_session(
    p_session_id UUID
  ) RETURNS TABLE (
    session_id UUID,
    session_remaining_seconds INTEGER
  ) LANGUAGE plpgsql SECURITY DEFINER
SET search_path = '' AS $$
DECLARE current_user_id UUID := (
    SELECT auth.uid()
  );
heartbeat_now TIMESTAMPTZ;
session_status public.voice_session_status;
session_started_at TIMESTAMPTZ;
session_reserved_seconds INTEGER;
elapsed_seconds INTEGER;
BEGIN IF current_user_id IS NULL THEN RAISE EXCEPTION 'Authentication required';
END IF;
IF p_session_id IS NULL THEN RAISE EXCEPTION 'Voice session id is required';
END IF;
PERFORM 1
FROM public.voice_quotas AS quota
WHERE quota.user_id = current_user_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Voice quota not found';
END IF;
SELECT session.status,
  session.started_at,
  session.reserved_seconds INTO session_status,
  session_started_at,
  session_reserved_seconds
FROM public.voice_sessions AS session
WHERE session.id = p_session_id
  AND session.user_id = current_user_id FOR
UPDATE;
IF NOT FOUND THEN RAISE EXCEPTION 'Voice session not found';
END IF;
heartbeat_now := CLOCK_TIMESTAMP();
IF session_status <> 'active'
OR session_started_at IS NULL THEN RETURN QUERY
SELECT p_session_id,
  0;
RETURN;
END IF;
elapsed_seconds := LEAST(
  session_reserved_seconds,
  GREATEST(
    0,
    FLOOR(
      EXTRACT(
        EPOCH
        FROM (heartbeat_now - session_started_at)
      )
    )::INTEGER
  )
);
IF elapsed_seconds >= session_reserved_seconds THEN
UPDATE public.voice_quotas AS quota
SET used_seconds = quota.used_seconds + session_reserved_seconds,
  reserved_seconds = quota.reserved_seconds - session_reserved_seconds,
  updated_at = heartbeat_now
WHERE quota.user_id = current_user_id;
UPDATE public.voice_sessions AS session
SET status = 'completed',
  charged_seconds = session_reserved_seconds,
  ended_at = session_started_at + MAKE_INTERVAL(secs => session_reserved_seconds),
  end_reason = 'quota_exhausted',
  updated_at = heartbeat_now
WHERE session.id = p_session_id;
RETURN QUERY
SELECT p_session_id,
  0;
RETURN;
END IF;
UPDATE public.voice_sessions AS session
SET last_heartbeat_at = heartbeat_now,
  updated_at = heartbeat_now
WHERE session.id = p_session_id;
RETURN QUERY
SELECT p_session_id,
  session_reserved_seconds - elapsed_seconds;
END;
$$;
REVOKE ALL ON FUNCTION public.heartbeat_voice_session(UUID)
FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.heartbeat_voice_session(UUID) TO authenticated;
