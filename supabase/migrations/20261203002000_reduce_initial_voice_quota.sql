ALTER TABLE public.voice_quotas
ALTER COLUMN granted_seconds SET DEFAULT 180;

COMMENT ON COLUMN public.voice_quotas.granted_seconds IS
  'Total voice seconds granted to the user. New quota rows start with 180 seconds.';
