import { expect, test } from "bun:test";
import type { WordSuggestion } from "@/features/vocabulary/dictionary-schema";
import { rankBulkCandidates } from "./bulk-candidate-ranking";

function suggestion(id: string, word: string, score: number): WordSuggestion {
  return {
    id,
    senseKey: id,
    word,
    meaningAr: id,
    type: "other",
    grammar: {},
    commonness: null,
    chunk: null,
    example: null,
    searchTerms: [],
    score,
    verbFamilyPath: null,
  };
}

test("bulk lookup keeps all five exact senses and excludes near matches", () => {
  const exact = Array.from({ length: 5 }, (_, index) =>
    suggestion(`sense-${index}`, "Haus", 1),
  );
  const match = rankBulkCandidates(
    { inputId: "input-1", text: "HAUS" },
    "de",
    [...exact, suggestion("near", "Haustür", 0.92)],
  );

  expect(match.matchKind).toBe("exact");
  expect(match.groups).toHaveLength(1);
  expect(match.groups[0]?.senses.map((sense) => sense.id)).toEqual(
    exact.map((sense) => sense.id),
  );
});

test("bulk lookup shows only the first three ranked fuzzy results", () => {
  const match = rankBulkCandidates(
    { inputId: "input-2", text: "hause" },
    "de",
    [
      suggestion("first", "Haus", 0.82),
      suggestion("second", "Häuser", 0.74),
      suggestion("third", "Haustür", 0.62),
      suggestion("fourth", "Hausbau", 0.55),
    ],
  );

  expect(match.matchKind).toBe("fuzzy");
  expect(match.groups.flatMap((group) => group.senses.map((sense) => sense.id))).toEqual([
    "first",
    "second",
    "third",
  ]);
});
