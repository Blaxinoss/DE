import type { LearningLanguage } from "@/features/learning/types";
import {
  parseGeneratedWords,
  type GeneratedWord,
} from "@/features/vocabulary/dictionary-schema";

type Input = { inputId: string; text: string };

export function parseGeneratedBatch(
  response: unknown,
  entries: Input[],
  language: LearningLanguage,
): {
  results: Array<{ inputId: string; query: string; suggestions: GeneratedWord[] }>;
  failedInputIds: string[];
} {
  if (
    !response ||
    typeof response !== "object" ||
    !("results" in response) ||
    !Array.isArray(response.results)
  ) {
    throw new Error("Gemini returned an invalid batch response");
  }

  const expected = new Map(entries.map((entry) => [entry.inputId, entry]));
  const seen = new Set<string>();
  const invalid = new Set<string>();
  const valid = new Map<string, GeneratedWord[]>();

  for (const item of response.results) {
    const candidate = item && typeof item === "object" ? item : null;
    const id =
      candidate && "inputId" in candidate && typeof candidate.inputId === "string"
        ? candidate.inputId
        : null;
    if (!id || !expected.has(id) || invalid.has(id)) continue;

    if (seen.has(id)) {
      valid.delete(id);
      invalid.add(id);
      continue;
    }
    seen.add(id);

    try {
      const suggestion =
        candidate && "suggestion" in candidate ? candidate.suggestion : undefined;
      valid.set(
        id,
        parseGeneratedWords({ suggestions: [suggestion] }, language).suggestions,
      );
    } catch {
      // One invalid entry must not discard other valid entries in the batch.
    }
  }

  return {
    results: entries.flatMap((entry) => {
      const suggestions = valid.get(entry.inputId);
      return suggestions
        ? [{ inputId: entry.inputId, query: entry.text, suggestions }]
        : [];
    }),
    failedInputIds: entries
      .filter((entry) => !valid.has(entry.inputId))
      .map((entry) => entry.inputId),
  };
}
