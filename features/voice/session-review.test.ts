import { describe, expect, mock, test } from "bun:test";
import type { VoiceSessionReview } from "./types";

mock.module("server-only", () => ({}));

const { parseVoiceSessionReview } = await import("./session-review");

function validReview(): VoiceSessionReview {
  return {
    summaryAr: "المحادثة كانت واضحة وفيها استخدام جيد للغة.",
    strengths: ["استخدمت زمن الماضي بشكل صحيح."],
    corrections: [
      {
        original: "Yesterday I go to work",
        corrected: "Yesterday I went to work",
        explanationAr: "بعد Yesterday هنا نستخدم الماضي went.",
        category: "grammar",
        severity: "important",
      },
    ],
    reviewPoints: ["راجع الماضي البسيط."],
    nextPracticeAr: "اتكلم المرة الجاية عن يوم سابق باستخدام الماضي.",
  };
}

describe("voice session review boundary", () => {
  test("accepts a compact structured review", () => {
    expect(parseVoiceSessionReview(validReview())).toEqual(validReview());
  });

  test("rejects unsupported correction categories", () => {
    const review = validReview();
    (review.corrections[0] as { category: string }).category = "spelling";
    expect(() => parseVoiceSessionReview(review)).toThrow();
  });

  test("limits the review to six useful corrections", () => {
    const review = validReview();
    review.corrections = Array.from({ length: 7 }, () => validReview().corrections[0]!);
    expect(() => parseVoiceSessionReview(review)).toThrow();
  });
});
