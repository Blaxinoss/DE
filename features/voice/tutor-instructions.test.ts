import { describe, expect, mock, test } from "bun:test";

mock.module("server-only", () => ({}));

const { createTutorInstructions } = await import("./tutor-instructions");

describe("createTutorInstructions", () => {
  test("keeps difficult vocabulary optional and limits how much is woven in", () => {
    const prompt = createTutorInstructions({
      language: "de",
      level: "B1",
      focusWords: [
        {
          word: "vermeiden",
          meaningAr: "يتجنب",
          type: "verb",
          chunk: "Fehler vermeiden",
          example: "Ich möchte diesen Fehler vermeiden.",
        },
      ],
      recurringWeakness: {
        type: "word_order",
        example: "Ich heute arbeite -> Ich arbeite heute",
      },
    });

    expect(prompt).toContain("CEFR B1");
    expect(prompt).toContain('"word":"vermeiden"');
    expect(prompt).toContain('"meaningArabic":"يتجنب"');
    expect(prompt).toContain("Across the whole session, weave in at most two");
    expect(prompt).toContain("optional review candidates, not the agenda");
    expect(prompt).toContain("Do not create a correction loop");
    expect(prompt).toContain("recurring word_order problem");
    expect(prompt).toContain("25 words total");
    expect(prompt).toContain("45 words total");
    expect(prompt).toContain("The learner should contribute most of the words");
  });

  test("still creates a complete conversation prompt without learning signals", () => {
    const prompt = createTutorInstructions({
      language: "en",
      level: "A1",
      focusWords: [],
      recurringWeakness: null,
    });

    expect(prompt).toContain("English conversation partner");
    expect(prompt).not.toContain("Quiet Review Candidates");
    expect(prompt).not.toContain("Previous Learning Signal");
    expect(prompt).toContain("Use Arabic briefly only");
  });

  test("sets hard brevity rules and prevents invented corrections", () => {
    const prompt = createTutorInstructions({
      language: "de",
      level: "B1",
      focusWords: [],
      recurringWeakness: null,
    });

    expect(prompt).toContain("no more than two short spoken sentences");
    expect(prompt).toContain("choose one yourself and ask one concrete question");
    expect(prompt).toContain("do not fill the silence");
    expect(prompt).toContain("Do not repeat or summarize");
    expect(prompt).toContain("Correct only words that appear");
    expect(prompt).toContain("Never invent a correction");
  });
});
