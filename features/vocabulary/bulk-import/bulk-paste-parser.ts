import type { LearningLanguage } from "@/features/learning/types";
import { normalizeSearchTerm } from "@/features/vocabulary/normalize-search-term";
import {
  MAX_BULK_IMPORT_ENTRIES,
  MAX_BULK_PASTED_TEXT_LENGTH,
} from "./bulk-import-config";
import { bulkImportEntrySchema, type BulkImportEntry } from "./bulk-import-schema";

const LIST_PREFIX = /^\s*(?:(?:[-*•])|(?:\d+[.)]))\s+/u;

function splitVocabularyLine(line: string): {
  text: string;
  translationHint: string | null;
} {
  const withoutPrefix = line.replace(LIST_PREFIX, "").trim();
  const tabIndex = withoutPrefix.indexOf("\t");

  if (tabIndex >= 0) {
    return {
      text: withoutPrefix.slice(0, tabIndex).trim(),
      translationHint: withoutPrefix.slice(tabIndex + 1).trim() || null,
    };
  }

  const spacedSeparator = withoutPrefix.match(/^(.*?)\s+(?:={1,2}|::|→|—)\s+(.+)$/u);
  if (spacedSeparator) {
    return {
      text: spacedSeparator[1]!.trim(),
      translationHint: spacedSeparator[2]!.trim() || null,
    };
  }

  const equalsIndex = withoutPrefix.indexOf("=");
  if (equalsIndex > 0) {
    return {
      text: withoutPrefix.slice(0, equalsIndex).trim(),
      translationHint: withoutPrefix.slice(equalsIndex + 1).trim() || null,
    };
  }

  return { text: withoutPrefix, translationHint: null };
}

export function parsePastedVocabulary(
  value: string,
  language: LearningLanguage,
  createId: () => string = () => crypto.randomUUID(),
): BulkImportEntry[] {
  if (value.length > MAX_BULK_PASTED_TEXT_LENGTH) {
    throw new Error("BULK_PASTED_TEXT_TOO_LARGE");
  }

  const entriesByWord = new Map<string, BulkImportEntry>();

  for (const rawLine of value.split(/\r?\n/u)) {
    if (!rawLine.trim()) continue;

    const parsed = splitVocabularyLine(rawLine);
    const entry = bulkImportEntrySchema.parse({
      inputId: createId(),
      text: parsed.text,
      translationHint: parsed.translationHint,
      grammarHint: null,
      needsReview: false,
    });
    const normalizedWord = normalizeSearchTerm(entry.text, language);
    const existing = entriesByWord.get(normalizedWord);

    if (existing) {
      if (!existing.translationHint && entry.translationHint) {
        entriesByWord.set(normalizedWord, {
          ...existing,
          translationHint: entry.translationHint,
        });
      }
      continue;
    }

    if (entriesByWord.size >= MAX_BULK_IMPORT_ENTRIES) {
      throw new Error("BULK_IMPORT_LIMIT_EXCEEDED");
    }

    entriesByWord.set(normalizedWord, entry);
  }

  return [...entriesByWord.values()];
}
