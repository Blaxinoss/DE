import { describe, expect, test } from "bun:test";
import { toGeminiJsonSchema } from "@/lib/ai/json-schema";
import {
  bulkCandidateLookupSchema,
  bulkExtractionResponseSchema,
  bulkGeneratedResponseSchema,
  bulkGenerationBatchSchema,
  geminiBulkExtractionSchema,
} from "../bulk-import-schema";

const firstId = "00000000-0000-4000-8000-000000000001";

describe("bulkCandidateLookupSchema", () => {
  test("accepts distinct normalized lookup inputs", () => {
    expect(
      bulkCandidateLookupSchema.parse({
        language: "de",
        entries: [{ inputId: firstId, text: "  erinnern  " }],
      }),
    ).toEqual({
      language: "de",
      entries: [{ inputId: firstId, text: "erinnern" }],
    });
  });

  test("rejects duplicate input ids", () => {
    const result = bulkCandidateLookupSchema.safeParse({
      language: "de",
      entries: [
        { inputId: firstId, text: "erinnern" },
        { inputId: firstId, text: "denken" },
      ],
    });

    expect(result.success).toBe(false);
  });

  test("enforces ten entries per AI generation batch", () => {
    const entries = Array.from({ length: 11 }, (_, index) => ({
      inputId: `00000000-0000-4000-8000-${String(index + 1).padStart(12, "0")}`,
      text: `word-${index}`,
      translationHint: null,
      grammarHint: null,
    }));
    expect(
      bulkGenerationBatchSchema.safeParse({ language: "de", entries }).success,
    ).toBe(false);
  });

  test("keeps the bulk Gemini response schema provider-compatible", () => {
    const schema = JSON.stringify(
      toGeminiJsonSchema(bulkGeneratedResponseSchema, "shape-only"),
    );
    expect(schema).not.toContain("superRefine");
    expect(schema).not.toContain("allOf");
    expect(schema).toContain('"results"');
    expect(schema).toContain('"suggestion"');
    expect(schema).not.toContain('"suggestions"');
    expect(schema).not.toContain("maxItems");
    expect(schema).not.toContain("format");
    expect(schema).not.toContain("pattern");
  });

  test("keeps file extraction limits local while sending Gemini a lighter schema", () => {
    const schema = JSON.stringify(toGeminiJsonSchema(geminiBulkExtractionSchema));
    expect(schema).toContain('"documentType"');
    expect(schema).toContain('"entries"');
    expect(schema).not.toContain("maxItems");
    expect(schema).not.toContain("maxLength");

    expect(
      bulkExtractionResponseSchema.safeParse({
        documentType: "vocabulary_list",
        hasMoreEntries: false,
        entries: [
          {
            text: "x".repeat(101),
            translationHint: null,
            grammarHint: null,
            needsReview: false,
          },
        ],
      }).success,
    ).toBe(false);
  });
});
