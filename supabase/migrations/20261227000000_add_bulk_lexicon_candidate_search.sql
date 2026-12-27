CREATE INDEX IF NOT EXISTS global_lexicon_search_terms_gin_idx
ON public.global_lexicon USING GIN (search_terms);

CREATE OR REPLACE FUNCTION public.search_global_lexicon_bulk_candidates(
  p_language TEXT,
  p_inputs JSONB,
  p_fuzzy_limit INTEGER DEFAULT 3
)
RETURNS TABLE (
  input_id TEXT,
  match_kind TEXT,
  matched_headword TEXT,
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
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  input_count INTEGER;
BEGIN
  IF (SELECT auth.uid()) IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  IF p_language IS NULL OR p_language NOT IN ('de', 'en') THEN
    RAISE EXCEPTION 'Unsupported learning language';
  END IF;

  IF p_inputs IS NULL OR JSONB_TYPEOF(p_inputs) <> 'array' THEN
    RAISE EXCEPTION 'Bulk lookup inputs must be an array';
  END IF;

  input_count := JSONB_ARRAY_LENGTH(p_inputs);
  IF input_count < 1 OR input_count > 200 THEN
    RAISE EXCEPTION 'Bulk lookup requires between 1 and 200 inputs';
  END IF;

  IF p_fuzzy_limit IS NULL OR p_fuzzy_limit < 1 OR p_fuzzy_limit > 5 THEN
    RAISE EXCEPTION 'Fuzzy headword limit must be between 1 and 5';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM JSONB_ARRAY_ELEMENTS(p_inputs) AS item(value)
    WHERE JSONB_TYPEOF(item.value) <> 'object'
      OR CHAR_LENGTH(TRIM(COALESCE(item.value->>'input_id', ''))) NOT BETWEEN 1 AND 100
      OR CHAR_LENGTH(COALESCE(item.value->>'query', '')) NOT BETWEEN 1 AND 100
      OR item.value->>'query' IS DISTINCT FROM TRIM(item.value->>'query')
  ) THEN
    RAISE EXCEPTION 'Every bulk lookup input requires a valid input_id and normalized query';
  END IF;

  IF EXISTS (
    SELECT item.value->>'input_id'
    FROM JSONB_ARRAY_ELEMENTS(p_inputs) AS item(value)
    GROUP BY item.value->>'input_id'
    HAVING COUNT(*) > 1
  ) THEN
    RAISE EXCEPTION 'Bulk lookup input ids must be unique';
  END IF;

  RETURN QUERY
  WITH inputs AS (
    SELECT
      item.ordinality AS input_order,
      item.value->>'input_id' AS input_id,
      item.value->>'query' AS query
    FROM JSONB_ARRAY_ELEMENTS(p_inputs) WITH ORDINALITY AS item(value, ordinality)
  ),
  exact_headwords AS (
    SELECT
      input.input_order,
      input.input_id,
      lexicon.normalized_word AS matched_headword,
      MAX(
        CASE
          WHEN lexicon.normalized_word = input.query THEN 1.0
          ELSE 0.98
        END
      )::DOUBLE PRECISION AS score
    FROM inputs AS input
    JOIN public.global_lexicon AS lexicon
      ON lexicon.language = p_language
      AND (
        lexicon.normalized_word = input.query
        OR lexicon.search_terms @> ARRAY[input.query]::TEXT[]
      )
    GROUP BY input.input_order, input.input_id, lexicon.normalized_word
  ),
  fuzzy_headword_scores AS (
    SELECT
      input.input_order,
      input.input_id,
      lexicon.normalized_word AS matched_headword,
      MAX(
        extensions.similarity(lexicon.normalized_word, input.query)
      )::DOUBLE PRECISION AS score
    FROM inputs AS input
    JOIN public.global_lexicon AS lexicon
      ON lexicon.language = p_language
      AND lexicon.normalized_word OPERATOR(extensions.%) input.query
    WHERE NOT EXISTS (
      SELECT 1
      FROM exact_headwords AS exact
      WHERE exact.input_id = input.input_id
    )
    GROUP BY input.input_order, input.input_id, lexicon.normalized_word
  ),
  ranked_fuzzy_headwords AS (
    SELECT
      fuzzy.*,
      ROW_NUMBER() OVER (
        PARTITION BY fuzzy.input_id
        ORDER BY fuzzy.score DESC, fuzzy.matched_headword ASC
      ) AS fuzzy_rank
    FROM fuzzy_headword_scores AS fuzzy
    WHERE fuzzy.score >= 0.34
  ),
  chosen_headwords AS (
    SELECT
      exact.input_order,
      exact.input_id,
      'exact'::TEXT AS match_kind,
      exact.matched_headword,
      exact.score
    FROM exact_headwords AS exact

    UNION ALL

    SELECT
      fuzzy.input_order,
      fuzzy.input_id,
      'fuzzy'::TEXT AS match_kind,
      fuzzy.matched_headword,
      fuzzy.score
    FROM ranked_fuzzy_headwords AS fuzzy
    WHERE fuzzy.fuzzy_rank <= p_fuzzy_limit
  )
  SELECT
    chosen.input_id,
    chosen.match_kind,
    chosen.matched_headword,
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
    chosen.score
  FROM chosen_headwords AS chosen
  JOIN public.global_lexicon AS lexicon
    ON lexicon.language = p_language
    AND lexicon.normalized_word = chosen.matched_headword
  ORDER BY
    chosen.input_order,
    CASE chosen.match_kind WHEN 'exact' THEN 0 ELSE 1 END,
    chosen.score DESC,
    lexicon.word ASC,
    lexicon.sense_key ASC;
END;
$$;

COMMENT ON FUNCTION public.search_global_lexicon_bulk_candidates(TEXT, JSONB, INTEGER) IS
'Returns every sense for exact matched headwords, otherwise every sense under the top fuzzy headwords. Queries must be normalized by the application canonicalizer.';

REVOKE ALL ON FUNCTION public.search_global_lexicon_bulk_candidates(TEXT, JSONB, INTEGER)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.search_global_lexicon_bulk_candidates(TEXT, JSONB, INTEGER)
TO authenticated;
