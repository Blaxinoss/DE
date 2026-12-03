create TYPE public.cefr_level AS ENUM(
    'A1',
    'A2',
    'B1',
    'B2',
    'C1',
    'C2'
);
create TYPE public.languages AS ENUM('en', 'de');
CREATE TABLE public.user_language_preferences(
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    language languages NOT NULL,
    cefr_level cefr_level NOT NULL,
    primary key(user_id, language)
);
ALTER TABLE public.user_language_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own language preferences" ON public.user_language_preferences FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
