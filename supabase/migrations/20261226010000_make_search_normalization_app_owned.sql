CREATE OR REPLACE FUNCTION public.search_global_lexicon(
  p_language TEXT,
  p_query TEXT,
  p_limit INTEGER DEFAULT 8
)
RETURNS TABLE (
  id UUID,
  language TEXT,
  sense_key TEXT,
  word TEXT,
  meaning_ar TEXT,
  type TEXT,
  grammar_json JSONB,
  commonness TEXT,
  chunk TEXT,
  example TEXT,
  search_terms TEXT[],
  score DOUBLE PRECISION
)
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  WITH input AS (
    SELECT p_query AS query
  ),
  ranked AS (
    SELECT
      lexicon.id,
      lexicon.language,
      lexicon.sense_key,
      lexicon.word,
      lexicon.meaning_ar,
      lexicon.type,
      lexicon.grammar_json,
      lexicon.commonness,
      lexicon.chunk,
      lexicon.example,
      lexicon.search_terms,
      CASE
        WHEN lexicon.normalized_word = input.query THEN 1.0
        WHEN input.query = ANY(lexicon.search_terms) THEN 0.98
        WHEN lexicon.normalized_word LIKE input.query || '%' THEN 0.92
        WHEN EXISTS (
          SELECT 1
          FROM UNNEST(lexicon.search_terms) AS term
          WHERE term LIKE input.query || '%'
        ) THEN 0.9
        ELSE GREATEST(
          extensions.similarity(lexicon.normalized_word, input.query),
          COALESCE((
            SELECT MAX(extensions.similarity(term, input.query))
            FROM UNNEST(lexicon.search_terms) AS term
          ), 0)
        )
      END AS score
    FROM public.global_lexicon AS lexicon
    CROSS JOIN input
    WHERE
      lexicon.language = p_language
      AND input.query <> ''
  )
  SELECT *
  FROM ranked
  WHERE ranked.score >= 0.34
  ORDER BY ranked.score DESC, ranked.word ASC
  LIMIT LEAST(GREATEST(p_limit, 1), 20);
$$;

COMMENT ON FUNCTION public.search_global_lexicon(TEXT, TEXT, INTEGER) IS
'Searches the shared lexicon. p_query must be normalized by the application canonicalizer.';
