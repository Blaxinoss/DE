import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { geminiModel } from "@/lib/ai/gemini-client";
import {
  WORD_DATA_VERSION,
  WordSuggestion,
} from "@/features/vocabulary/dictionary-schema";
import type { Database, Json } from "@/lib/database.types";
import { LearningLanguage } from "@/features/learning/types";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { normalizeSearchTerm } from "@/features/vocabulary/normalize-search-term";
import { rankBulkCandidates } from "@/features/vocabulary/bulk-import/bulk-candidate-ranking";
import type { BulkCandidateMatch } from "@/features/vocabulary/bulk-import/bulk-import-schema";

type LexiconSearchRow =
  Database["public"]["Functions"]["search_global_lexicon"]["Returns"][number];

type BulkLexiconSearchRow =
  Database["public"]["Functions"]["search_global_lexicon_bulk"]["Returns"][number];

type LexiconRow = Database["public"]["Tables"]["global_lexicon"]["Row"];

function hasLexiconResult(
  row: BulkLexiconSearchRow,
): row is BulkLexiconSearchRow & LexiconSearchRow {
  return row.id !== null;
}

function fromSearchRow(row: LexiconSearchRow): WordSuggestion {
  return {
    id: row.id,
    senseKey: row.sense_key,
    word: row.word,
    meaningAr: row.meaning_ar,
    type: row.type as WordSuggestion["type"],
    grammar: (row.grammar_json as Record<string, unknown>) ?? {},
    commonness: row.commonness,
    chunk: row.chunk,
    example: row.example,
    searchTerms: row.search_terms,
    score: row.score,
    verbFamilyPath: null,
  };
}

function fromRow(row: LexiconRow): WordSuggestion {
  return {
    id: row.id,
    senseKey: row.sense_key,
    word: row.word,
    meaningAr: row.meaning_ar,
    type: row.type as WordSuggestion["type"],
    grammar: (row.grammar_json as Record<string, unknown>) ?? {},
    commonness: row.commonness,
    chunk: row.chunk,
    example: row.example,
    searchTerms: row.search_terms,
    score: null,
    verbFamilyPath: null,
  };
}

export async function searchSharedDictionary(
  client: SupabaseClient<Database>,
  language: LearningLanguage,
  query: string,
): Promise<WordSuggestion[]> {
  const { data, error } = await client.rpc("search_global_lexicon", {
    p_language: language,
    p_query: normalizeSearchTerm(query, language),
    p_limit: 8,
  });

  if (error) throw error;
  return (data ?? []).map(fromSearchRow);
}

export async function searchSharedDictionaryBulkCandidates(
  client: SupabaseClient<Database>,
  language: LearningLanguage,
  entries: Array<{ inputId: string; text: string }>,
): Promise<BulkCandidateMatch[]> {
  const inputs = entries.map((entry) => ({
    input_id: entry.inputId,
    query: normalizeSearchTerm(entry.text, language),
  }));
  const { data, error } = await client.rpc("search_global_lexicon_bulk", {
    p_language: language,
    p_inputs: inputs as Json,
    p_limit: 5,
  });
  if (error) throw error;

  const suggestionsByInput = new Map<string, WordSuggestion[]>();
  for (const row of data ?? []) {
    if (!hasLexiconResult(row)) continue;
    const suggestions = suggestionsByInput.get(row.input_id) ?? [];
    suggestions.push(fromSearchRow(row));
    suggestionsByInput.set(row.input_id, suggestions);
  }

  return entries.map((entry) =>
    rankBulkCandidates(
      entry,
      language,
      suggestionsByInput.get(entry.inputId) ?? [],
    ),
  );
}

export async function saveGeneratedDictionaryEntries(
  language: LearningLanguage,
  query: string,
  suggestions: WordSuggestion[],
): Promise<WordSuggestion[]> {
  const normalizedQuery = normalizeSearchTerm(query, language);
  const entries = suggestions.map((candidate) => {
    const searchTerms = [query, candidate.word, ...candidate.searchTerms]
      .map((term) => normalizeSearchTerm(term, language))
      .filter((term, index, all) => term && all.indexOf(term) === index);

    return {
      sense_key: candidate.senseKey,
      word: candidate.word,
      normalized_word: normalizeSearchTerm(candidate.word, language),
      meaning_ar: candidate.meaningAr,
      type: candidate.type,
      grammar_json: candidate.grammar as Json,
      commonness: candidate.commonness,
      chunk: candidate.chunk,
      example: candidate.example,
      search_terms: [...new Set([normalizedQuery, ...searchTerms])],
      verb_family_path: candidate.verbFamilyPath,
    };
  });

  const { data, error } = await createAdminSupabaseClient().rpc(
    "save_generated_lexicon_entries",
    {
      p_language: language,
      p_entries: entries as Json,
      p_model: geminiModel,
      p_schema_version: WORD_DATA_VERSION,
    },
  );

  if (error) throw error;
  return (data as LexiconRow[]).map(fromRow);
}
