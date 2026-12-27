"use server";

import { ZodError } from "zod";
import { consumeAiQuota } from "@/lib/ai/quota";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { saveGeneratedDictionaryEntries } from "@/features/vocabulary/shared-dictionary-repository";
import type { WordSuggestion } from "@/features/vocabulary/dictionary-schema";
import { generateDictionaryBatch } from "./bulk-gemini-generator";
import { bulkGenerationBatchSchema } from "./bulk-import-schema";

export type SavedDictionaryBatchResult =
  | {
      ok: true;
      results: Array<{
        inputId: string;
        query: string;
        suggestions: WordSuggestion[];
      }>;
      failedInputIds: string[];
    }
  | { ok: false; error: string };

function errorMessage(error: unknown): string {
  if (error instanceof ZodError) return "Check this vocabulary batch and try again.";
  if (error instanceof Error && error.message === "AI_DAILY_LIMIT_REACHED") {
    return "You have reached today's AI vocabulary limit.";
  }
  if (error instanceof Error && error.message === "AI_QUOTA_CHECK_FAILED") {
    return "Could not check your AI allowance. Please try again.";
  }
  if (error instanceof Error && error.message === "GEMINI_API_KEY is missing") {
    return "AI vocabulary generation is not configured.";
  }
  console.error("Could not generate the bulk vocabulary batch.", error);
  return "Could not generate this vocabulary batch.";
}

export async function generateAndSaveDictionaryBatch(
  rawInput: unknown,
): Promise<SavedDictionaryBatchResult> {
  try {
    const input = bulkGenerationBatchSchema.parse(rawInput);
    const client = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await client.auth.getUser();
    if (authError || !user) {
      return { ok: false, error: "Your session expired. Please sign in again." };
    }

    await consumeAiQuota(client, "generate_word");
    const generated = await generateDictionaryBatch(input);
    const failed = new Set(generated.failedInputIds);
    const results: Array<{
      inputId: string;
      query: string;
      suggestions: WordSuggestion[];
    }> = [];

    for (const result of generated.results) {
      try {
        const suggestions = await saveGeneratedDictionaryEntries(
          input.language,
          result.query,
          result.suggestions,
        );
        if (suggestions.length === 0) throw new Error("No generated senses were saved");
        results.push({ ...result, suggestions });
      } catch (error) {
        console.error(`Could not save bulk input ${result.inputId}.`, error);
        failed.add(result.inputId);
      }
    }

    return {
      ok: true,
      results,
      failedInputIds: input.entries
        .filter((entry) => failed.has(entry.inputId))
        .map((entry) => entry.inputId),
    };
  } catch (error) {
    return { ok: false, error: errorMessage(error) };
  }
}
