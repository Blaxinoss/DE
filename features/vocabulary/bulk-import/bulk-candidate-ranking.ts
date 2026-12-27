import type { LearningLanguage } from "@/features/learning/types";
import type { WordSuggestion } from "@/features/vocabulary/dictionary-schema";
import { normalizeSearchTerm } from "@/features/vocabulary/normalize-search-term";
import { BULK_FUZZY_RESULT_LIMIT } from "./bulk-import-config";
import type { BulkCandidateGroup, BulkCandidateMatch } from "./bulk-import-schema";

export function rankBulkCandidates(
  entry: { inputId: string; text: string },
  language: LearningLanguage,
  rankedSuggestions: WordSuggestion[],
): BulkCandidateMatch {
  const query = normalizeSearchTerm(entry.text, language);
  const exact = rankedSuggestions.filter(
    (suggestion) =>
      normalizeSearchTerm(suggestion.word, language) === query ||
      suggestion.searchTerms.includes(query),
  );
  const candidates = exact.length > 0
    ? exact
    : rankedSuggestions.slice(0, BULK_FUZZY_RESULT_LIMIT);
  const groupsByHeadword = new Map<string, BulkCandidateGroup>();

  for (const suggestion of candidates) {
    const headword = normalizeSearchTerm(suggestion.word, language);
    const group = groupsByHeadword.get(headword) ?? {
      headword,
      score: suggestion.score ?? 0,
      senses: [],
    };
    if (!group.senses.some((sense) => sense.id === suggestion.id)) {
      group.senses.push(suggestion);
    }
    groupsByHeadword.set(headword, group);
  }

  return {
    inputId: entry.inputId,
    query: entry.text,
    matchKind: groupsByHeadword.size === 0 ? null : exact.length > 0 ? "exact" : "fuzzy",
    groups: [...groupsByHeadword.values()],
  };
}
