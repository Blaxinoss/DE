import { expect, test } from "bun:test";
import { buildBulkGenerationPrompt } from "../bulk-generation-prompt";
import { bulkGenerationBatchSchema } from "../bulk-import-schema";

const entries = [
  {
    inputId: "00000000-0000-4000-8000-000000000001",
    text: "einstellen",
    translationHint: "يوظف",
    grammarHint: null,
  },
  {
    inputId: "00000000-0000-4000-8000-000000000002",
    text: "gehen",
    translationHint: null,
    grammarHint: null,
  },
];

test("bulk prompt adds batch-specific depth rules to the shared instructions", () => {
  const input = bulkGenerationBatchSchema.parse({ language: "de", entries });
  const prompt = buildBulkGenerationPrompt(input, "SHARED_DICTIONARY_RULES");

  expect(prompt).toStartWith("SHARED_DICTIONARY_RULES");
  expect(prompt).toContain(
    "same linguistic depth expected from an individual dictionary request",
  );
  expect(prompt).toContain("Essential inflections are the minimum");
  expect(prompt).toContain("prioritize educational value over brevity");
  expect(prompt).toContain("do not repeat it in commonCollocation");
  expect(prompt).toContain("one singular suggestion object");
  expect(prompt).toContain("partizipII and separable");
  expect(prompt).toContain('"inputId":"00000000-0000-4000-8000-000000000001"');
  expect(prompt).toContain('"inputId":"00000000-0000-4000-8000-000000000002"');
  expect(prompt).not.toContain("Return 1 to 3");
});
