import { describe, expect, test } from "bun:test";
import { parsePastedVocabulary } from "../bulk-paste-parser";

function ids() {
  let index = 0;
  return () => `00000000-0000-4000-8000-${String(++index).padStart(12, "0")}`;
}

describe("parsePastedVocabulary", () => {
  test("parses numbered lines and preserves Arabic translation hints", () => {
    const entries = parsePastedVocabulary(
      "1. sich erinnern = يتذكر\n2) abhängig von\tيعتمد على\n• zuverlässig",
      "de",
      ids(),
    );

    expect(
      entries.map(({ text, translationHint }) => ({ text, translationHint })),
    ).toEqual([
      { text: "sich erinnern", translationHint: "يتذكر" },
      { text: "abhängig von", translationHint: "يعتمد على" },
      { text: "zuverlässig", translationHint: null },
    ]);
  });

  test("does not split ordinary hyphens or multi-word expressions", () => {
    const [entry] = parsePastedVocabulary("state-of-the-art expression", "en", ids());

    expect(entry?.text).toBe("state-of-the-art expression");
    expect(entry?.translationHint).toBeNull();
  });

  test("deduplicates with the canonical language normalizer", () => {
    const entries = parsePastedVocabulary("ERINNERN\nerinnern = يتذكر", "de", ids());

    expect(entries).toHaveLength(1);
    expect(entries[0]).toMatchObject({
      text: "ERINNERN",
      translationHint: "يتذكر",
    });
  });

  test("keeps the technical safety limit above the old 30-word product cap", () => {
    const input = Array.from({ length: 31 }, (_, index) => `word-${index}`).join("\n");

    expect(parsePastedVocabulary(input, "en", ids())).toHaveLength(31);
  });
});
