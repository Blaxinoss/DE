ALTER TABLE public.voice_sessions
ADD CONSTRAINT voice_sessions_id_user_id_key UNIQUE (id, user_id);

CREATE TABLE public.voice_session_feedback (
  session_id UUID PRIMARY KEY,
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  feedback TEXT CHECK (
    feedback IS NULL
    OR CHAR_LENGTH(BTRIM(feedback)) BETWEEN 1 AND 1000
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT voice_session_feedback_session_owner_fkey
    FOREIGN KEY (session_id, user_id)
    REFERENCES public.voice_sessions(id, user_id)
    ON DELETE CASCADE
);

ALTER TABLE public.voice_session_feedback ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.voice_session_feedback FROM anon, authenticated;
GRANT INSERT ON public.voice_session_feedback TO authenticated;

CREATE POLICY "voice_session_feedback_insert"
ON public.voice_session_feedback
FOR INSERT
TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));

