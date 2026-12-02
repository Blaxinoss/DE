CREATE OR REPLACE FUNCTION public.recover_stale_voice_session(
  p_user_id UUID,
  p_now TIMESTAMPTZ DEFAULT CLOCK_TIMESTAMP()
)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  stale_session_id UUID;
  stale_session_status public.voice_session_status;
  stale_started_at TIMESTAMPTZ;
  stale_created_at TIMESTAMPTZ;
  stale_last_heartbeat_at TIMESTAMPTZ;
  stale_reserved_seconds INTEGER;
  charged_for_session INTEGER;
  recovered_ended_at TIMESTAMPTZ;
  recovered_end_reason TEXT;
BEGIN
  IF p_user_id IS NULL THEN
    RETURN;
  END IF;

  PERFORM 1
  FROM public.voice_quotas AS quota
  WHERE quota.user_id = p_user_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  SELECT
    session.id,
    session.status,
    session.started_at,
    session.created_at,
    session.last_heartbeat_at,
    session.reserved_seconds
  INTO
    stale_session_id,
    stale_session_status,
    stale_started_at,
    stale_created_at,
    stale_last_heartbeat_at,
    stale_reserved_seconds
  FROM public.voice_sessions AS session
  WHERE session.user_id = p_user_id
    AND session.status IN ('created', 'active')
  FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF stale_session_status = 'created' THEN
    IF stale_created_at > p_now - INTERVAL '2 minutes' THEN
      RETURN;
    END IF;

    charged_for_session := 0;
    recovered_ended_at := p_now;
    recovered_end_reason := 'setup_timeout_recovered';
  ELSE
    IF stale_started_at IS NULL THEN
      RAISE EXCEPTION 'Active voice session has no start time';
    END IF;

    -- A missing heartbeat is stronger evidence of disconnect than wall-clock age.
    -- This prevents an abandoned browser tab from consuming its whole reservation.
    IF COALESCE(stale_last_heartbeat_at, stale_started_at) <= p_now - INTERVAL '45 seconds' THEN
      charged_for_session := LEAST(
        stale_reserved_seconds,
        GREATEST(
          0,
          FLOOR(
            EXTRACT(
              EPOCH FROM (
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
    ELSIF stale_started_at + MAKE_INTERVAL(secs => stale_reserved_seconds) <= p_now THEN
      charged_for_session := stale_reserved_seconds;
      recovered_ended_at := stale_started_at + MAKE_INTERVAL(secs => stale_reserved_seconds);
      recovered_end_reason := 'quota_timeout_recovered';
    ELSE
      RETURN;
    END IF;
  END IF;

  UPDATE public.voice_quotas AS quota
  SET
    used_seconds = quota.used_seconds + charged_for_session,
    reserved_seconds = quota.reserved_seconds - stale_reserved_seconds,
    updated_at = p_now
  WHERE quota.user_id = p_user_id;

  UPDATE public.voice_sessions AS session
  SET
    status = 'abandoned',
    charged_seconds = charged_for_session,
    ended_at = recovered_ended_at,
    end_reason = recovered_end_reason,
    updated_at = p_now
  WHERE session.id = stale_session_id;
END;
$$;

REVOKE ALL ON FUNCTION public.recover_stale_voice_session(UUID, TIMESTAMPTZ)
FROM PUBLIC, anon, authenticated;

DO $$
DECLARE
  open_session RECORD;
BEGIN
  FOR open_session IN
    SELECT DISTINCT session.user_id
    FROM public.voice_sessions AS session
    WHERE session.status IN ('created', 'active')
  LOOP
    PERFORM public.recover_stale_voice_session(open_session.user_id);
  END LOOP;
END;
$$;
