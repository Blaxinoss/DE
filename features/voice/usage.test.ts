import { describe, expect, test } from "bun:test";
import { addVoiceUsage, emptyVoiceUsage } from "./usage";

describe("addVoiceUsage", () => {
  test("adds every token category across response.done events", () => {
    const first = addVoiceUsage(emptyVoiceUsage, {
      input_tokens: 100,
      output_tokens: 40,
      total_tokens: 140,
      input_token_details: {
        text_tokens: 20,
        audio_tokens: 80,
        cached_tokens: 30,
        cached_tokens_details: {
          text_tokens: 10,
          audio_tokens: 20,
        },
      },
      output_token_details: {
        text_tokens: 10,
        audio_tokens: 30,
      },
    });

    const total = addVoiceUsage(first, {
      input_tokens: 50,
      output_tokens: 25,
      total_tokens: 75,
      input_token_details: {
        text_tokens: 5,
        audio_tokens: 45,
        cached_tokens: 15,
        cached_tokens_details: {
          text_tokens: 5,
          audio_tokens: 10,
        },
      },
      output_token_details: {
        text_tokens: 5,
        audio_tokens: 20,
      },
    });

    expect(total).toEqual({
      inputTokens: 150,
      inputTextTokens: 25,
      inputAudioTokens: 125,
      cachedInputTokens: 45,
      cachedInputTextTokens: 15,
      cachedInputAudioTokens: 30,
      outputTokens: 65,
      outputTextTokens: 15,
      outputAudioTokens: 50,
      totalTokens: 215,
    });
  });

  test("ignores a response without usage", () => {
    expect(addVoiceUsage(emptyVoiceUsage, null)).toBe(emptyVoiceUsage);
  });

  test("treats missing nested token details as zero", () => {
    expect(
      addVoiceUsage(emptyVoiceUsage, {
        input_tokens: 3,
        output_tokens: 2,
        total_tokens: 5,
      }),
    ).toEqual({
      ...emptyVoiceUsage,
      inputTokens: 3,
      outputTokens: 2,
      totalTokens: 5,
    });
  });
});
