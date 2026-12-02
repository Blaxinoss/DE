import type { RealtimeResponseUsage, VoiceUsageTotals } from "./types";

export const emptyVoiceUsage: VoiceUsageTotals = {
  inputTokens: 0,
  inputTextTokens: 0,
  inputAudioTokens: 0,
  cachedInputTokens: 0,
  cachedInputTextTokens: 0,
  cachedInputAudioTokens: 0,
  outputTokens: 0,
  outputTextTokens: 0,
  outputAudioTokens: 0,
  totalTokens: 0,
};

export function addVoiceUsage(
  current: VoiceUsageTotals,
  usage: RealtimeResponseUsage | null | undefined,
): VoiceUsageTotals {
  if (!usage) return current;

  return {
    inputTokens: current.inputTokens + (usage.input_tokens ?? 0),
    inputTextTokens:
      current.inputTextTokens + (usage.input_token_details?.text_tokens ?? 0),
    inputAudioTokens:
      current.inputAudioTokens + (usage.input_token_details?.audio_tokens ?? 0),
    cachedInputTokens:
      current.cachedInputTokens + (usage.input_token_details?.cached_tokens ?? 0),
    cachedInputTextTokens:
      current.cachedInputTextTokens +
      (usage.input_token_details?.cached_tokens_details?.text_tokens ?? 0),
    cachedInputAudioTokens:
      current.cachedInputAudioTokens +
      (usage.input_token_details?.cached_tokens_details?.audio_tokens ?? 0),
    outputTokens: current.outputTokens + (usage.output_tokens ?? 0),
    outputTextTokens:
      current.outputTextTokens + (usage.output_token_details?.text_tokens ?? 0),
    outputAudioTokens:
      current.outputAudioTokens + (usage.output_token_details?.audio_tokens ?? 0),
    totalTokens: current.totalTokens + (usage.total_tokens ?? 0),
  };
}
