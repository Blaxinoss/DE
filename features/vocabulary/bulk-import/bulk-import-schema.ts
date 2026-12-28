import { z } from "zod";
import { learningLanguages } from "@/features/learning/types";
import {
  generatedWordSchema,
  type WordSuggestion,
} from "@/features/vocabulary/dictionary-schema";
import {
  BULK_GENERATION_BATCH_SIZE,
  MAX_BULK_IMPORT_ENTRIES,
} from "./bulk-import-config";

export const bulkImportEntrySchema = z.object({
  inputId: z.string().uuid(),
  text: z.string().trim().min(1).max(100),
  translationHint: z.string().trim().min(1).max(500).nullable(),
  grammarHint: z.string().trim().min(1).max(300).nullable(),
  needsReview: z.boolean(),
});

export const bulkCandidateLookupSchema = z
  .object({
    language: z.enum(learningLanguages),
    entries: z
      .array(bulkImportEntrySchema.pick({ inputId: true, text: true }))
      .min(1)
      .max(MAX_BULK_IMPORT_ENTRIES),
  })
  .superRefine((input, context) => {
    const ids = new Set<string>();

    input.entries.forEach((entry, index) => {
      if (ids.has(entry.inputId)) {
        context.addIssue({
          code: "custom",
          message: "Bulk input ids must be unique",
          path: ["entries", index, "inputId"],
        });
      }
      ids.add(entry.inputId);
    });
  });

export type BulkImportEntry = z.infer<typeof bulkImportEntrySchema>;
export type BulkCandidateLookupInput = z.infer<typeof bulkCandidateLookupSchema>;

export const bulkDocumentTypeSchema = z.enum([
  "vocabulary_list",
  "mixed_vocabulary",
  "continuous_text",
  "unreadable",
  "irrelevant",
]);

export const geminiBulkExtractionSchema = z.object({
  documentType: bulkDocumentTypeSchema,
  hasMoreEntries: z.boolean(),
  entries: z.array(
    z.object({
      text: z.string(),
      translationHint: z.string().nullable(),
      grammarHint: z.string().nullable(),
      needsReview: z.boolean(),
    }),
  ),
});

export const bulkExtractionResponseSchema = z.object({
  documentType: bulkDocumentTypeSchema,
  hasMoreEntries: z.boolean(),
  entries: z
    .array(
      z.object({
        text: z.string().trim().min(1).max(100),
        translationHint: z.string().trim().min(1).max(500).nullable(),
        grammarHint: z.string().trim().min(1).max(300).nullable(),
        needsReview: z.boolean(),
      }),
    )
    .max(MAX_BULK_IMPORT_ENTRIES),
});

export const bulkGenerationEntrySchema = bulkImportEntrySchema.pick({
  inputId: true,
  text: true,
  translationHint: true,
  grammarHint: true,
});

export const bulkGenerationBatchSchema = z
  .object({
    language: z.enum(learningLanguages),
    entries: z.array(bulkGenerationEntrySchema).min(1).max(BULK_GENERATION_BATCH_SIZE),
  })
  .superRefine((input, context) => {
    const ids = new Set<string>();
    input.entries.forEach((entry, index) => {
      if (ids.has(entry.inputId)) {
        context.addIssue({
          code: "custom",
          message: "Bulk generation input ids must be unique",
          path: ["entries", index, "inputId"],
        });
      }
      ids.add(entry.inputId);
    });
  });

export const bulkGeneratedResponseSchema = z.object({
  results: z
    .array(
      z.object({
        inputId: z.string().uuid(),
        suggestion: generatedWordSchema,
      }),
    )
    .min(1)
    .max(BULK_GENERATION_BATCH_SIZE),
});

export type BulkDocumentType = z.infer<typeof bulkDocumentTypeSchema>;
export type BulkExtractionResponse = z.infer<typeof bulkExtractionResponseSchema>;
export type BulkGenerationBatch = z.infer<typeof bulkGenerationBatchSchema>;

export type BulkCandidateMatch = {
  inputId: string;
  query: string;
  suggestions: WordSuggestion[];
  generatedSuggestions: WordSuggestion[];
};
