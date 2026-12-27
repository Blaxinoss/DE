CREATE OR REPLACE FUNCTION public.search_global_lexicon_bulk(
  p_language TEXT,
  p_inputs JSONB,
  p_limit INTEGER DEFAULT 5
)
RETURNS TABLE (
  input_id TEXT,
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

  IF JSONB_ARRAY_LENGTH(p_inputs) NOT BETWEEN 1 AND 200 THEN
    RAISE EXCEPTION 'Bulk lookup requires between 1 and 200 inputs';
  END IF;

  IF p_limit IS NULL OR p_limit NOT BETWEEN 1 AND 5 THEN
    RAISE EXCEPTION 'Bulk lookup limit must be between 1 and 5';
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
  SELECT
    input.value->>'input_id',
    result.id,
    result.language,
    result.sense_key,
    result.word,
    result.meaning_ar,
    result.type,
    result.grammar_json,
    result.commonness,
    result.chunk,
    result.example,
    result.search_terms,
    result.score
  FROM JSONB_ARRAY_ELEMENTS(p_inputs) WITH ORDINALITY AS input(value, position)
  LEFT JOIN LATERAL public.search_global_lexicon(
    p_language,
    input.value->>'query',
    p_limit
  ) AS result ON TRUE
  ORDER BY input.position, result.score DESC NULLS LAST, result.word ASC NULLS LAST;
END;
$$;

COMMENT ON FUNCTION public.search_global_lexicon_bulk(TEXT, JSONB, INTEGER) IS
'Runs the existing single-word ranked search for each normalized input in one RPC request.';

REVOKE ALL ON FUNCTION public.search_global_lexicon_bulk(TEXT, JSONB, INTEGER)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.search_global_lexicon_bulk(TEXT, JSONB, INTEGER)
TO authenticated;
