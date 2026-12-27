DROP FUNCTION IF EXISTS public.search_global_lexicon_bulk_candidates(TEXT, JSONB, INTEGER);

DROP INDEX IF EXISTS public.global_lexicon_search_terms_gin_idx;
