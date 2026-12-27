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
import { BULK_FUZZY_HEADWORD_LIMIT } from "@/features/vocabulary/bulk-import/bulk-import-config";
import type {
  BulkCandidateGroup,
  BulkCandidateMatch,
} from "@/features/vocabulary/bulk-import/bulk-import-schema";

type LexiconSearchRow =
  Database["public"]["Functions"]["search_global_lexicon"]["Returns"][number];

type BulkLexiconSearchRow =
  Database["public"]["Functions"]["search_global_lexicon_bulk_candidates"]["Returns"][number];

type LexiconRow = Database["public"]["Tables"]["global_lexicon"]["Row"];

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
  const { data, error } = await client.rpc("search_global_lexicon_bulk_candidates", {
    p_language: language,
    p_inputs: inputs as Json,
    p_fuzzy_limit: BULK_FUZZY_HEADWORD_LIMIT,
  });

  if (error) throw error;

  const rowsByInput = new Map<string, BulkLexiconSearchRow[]>();
  for (const row of data ?? []) {
    const rows = rowsByInput.get(row.input_id) ?? [];
    rows.push(row);
    rowsByInput.set(row.input_id, rows);
  }

  return entries.map((entry) => {
    const rows = rowsByInput.get(entry.inputId) ?? [];
    const groupsByHeadword = new Map<string, BulkCandidateGroup>();

    for (const row of rows) {
      const group = groupsByHeadword.get(row.matched_headword) ?? {
        headword: row.matched_headword,
        score: row.score,
        senses: [],
      };

      if (!group.senses.some((sense) => sense.id === row.id)) {
        group.senses.push(fromSearchRow(row));
      }
      groupsByHeadword.set(row.matched_headword, group);
    }

    return {
      inputId: entry.inputId,
      query: entry.text,
      matchKind:
        rows[0]?.match_kind === "exact" || rows[0]?.match_kind === "fuzzy"
          ? rows[0].match_kind
          : null,
      groups: [...groupsByHeadword.values()],
    };
  });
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
