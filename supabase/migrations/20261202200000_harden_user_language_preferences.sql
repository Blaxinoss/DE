ALTER TABLE public.user_language_preferences
ALTER COLUMN language TYPE TEXT USING language::TEXT;

DROP TYPE public.languages;

ALTER TABLE public.user_language_preferences
ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
ADD CONSTRAINT user_language_preferences_language_check
CHECK (language IN ('de', 'en'));

DROP POLICY "Users manage own language preferences"
ON public.user_language_preferences;

REVOKE ALL ON public.user_language_preferences FROM anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON public.user_language_preferences TO authenticated;

CREATE POLICY "users_select_own_language_preferences"
ON public.user_language_preferences
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

CREATE POLICY "users_insert_own_language_preferences"
ON public.user_language_preferences
FOR INSERT
TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));

CREATE POLICY "users_update_own_language_preferences"
ON public.user_language_preferences
FOR UPDATE
TO authenticated
USING (user_id = (SELECT auth.uid()))
WITH CHECK (user_id = (SELECT auth.uid()));
