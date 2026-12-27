import "server-only";

import {
  buildDictionaryInstructions,
  toWordSuggestion,
} from "@/features/vocabulary/gemini-word-generator";
import type { WordSuggestion } from "@/features/vocabulary/dictionary-schema";
import { geminiModel, getGeminiClient } from "@/lib/ai/gemini-client";
import { toGeminiJsonSchema } from "@/lib/ai/json-schema";
import {
  bulkGeneratedResponseSchema,
  bulkGenerationBatchSchema,
} from "./bulk-import-schema";
import { parseGeneratedBatch } from "./bulk-generated-response";
import { buildBulkGenerationPrompt } from "./bulk-generation-prompt";

export type BulkGeneratedResult = {
  inputId: string;
  query: string;
  suggestions: WordSuggestion[];
};

export async function generateDictionaryBatch(
  input: ReturnType<typeof bulkGenerationBatchSchema.parse>,
): Promise<{ results: BulkGeneratedResult[]; failedInputIds: string[] }> {
  const response = await getGeminiClient().models.generateContent({
    model: geminiModel,
    contents: buildBulkGenerationPrompt(
      input,
      buildDictionaryInstructions(input.language, "bulk"),
    ),
    config: {
      responseMimeType: "application/json",
      responseJsonSchema: toGeminiJsonSchema(bulkGeneratedResponseSchema, "shape-only"),
      httpOptions: { timeout: 45_000 },
    },
  });
  if (!response.text) throw new Error("Gemini returned an empty response");

  const parsed = parseGeneratedBatch(
    JSON.parse(response.text),
    input.entries,
    input.language,
  );
  return {
    results: parsed.results.map((result) => ({
      ...result,
      suggestions: result.suggestions.map(toWordSuggestion),
    })),
    failedInputIds: parsed.failedInputIds,
  };
}
