import { expect, test } from "bun:test";
import { parseGeneratedBatch } from "../bulk-generated-response";

const first = "00000000-0000-4000-8000-000000000001";
const second = "00000000-0000-4000-8000-000000000002";
const third = "00000000-0000-4000-8000-000000000003";
const entries = [
  { inputId: first, text: "Haus" },
  { inputId: second, text: "gehen" },
  { inputId: third, text: "Baum" },
];

function item(inputId: string, word: string) {
  return {
    inputId,
    suggestion: {
      senseKey: `${word.toLowerCase()}-noun`,
      word,
      meaningAr: "معنى",
      type: "noun",
      grammarFacts: [],
      commonness: "common",
      chunk: null,
      example: null,
      searchTerms: [word],
      verbFamilyPath: null,
    },
  };
}

test("keeps valid words when another input is missing or invalid", () => {
  const parsed = parseGeneratedBatch(
    {
      results: [
        item(first, "Haus"),
        { inputId: second, suggestion: { word: "gehen" } },
        item(third, "Baum"),
      ],
    },
    entries,
    "de",
  );

  expect(parsed.results.map((result) => result.inputId)).toEqual([first, third]);
  expect(parsed.results.map((result) => result.suggestions.length)).toEqual([1, 1]);
  expect(parsed.failedInputIds).toEqual([second]);
});

test("does not accept the old suggestions array response", () => {
  const parsed = parseGeneratedBatch(
    { results: [{ inputId: first, suggestions: [item(first, "Haus").suggestion] }] },
    entries,
    "de",
  );

  expect(parsed.results).toEqual([]);
  expect(parsed.failedInputIds).toEqual([first, second, third]);
});

test("rejects only a duplicated input id instead of the whole batch", () => {
  const parsed = parseGeneratedBatch(
    { results: [item(first, "Haus"), item(first, "Haus"), item(second, "Weg")] },
    entries,
    "de",
  );

  expect(parsed.results.map((result) => result.inputId)).toEqual([second]);
  expect(parsed.failedInputIds).toEqual([first, third]);
});

test("rejects a response without a results array", () => {
  expect(() => parseGeneratedBatch({}, entries, "de")).toThrow(
    "invalid batch response",
  );
});
