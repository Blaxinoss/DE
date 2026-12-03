import type { LearningLanguage } from "@/features/learning/types";

export const voiceConnectionStatuses = [
  "idle",
  "requesting_permission",
  "connecting",
  "active",
  "ending",
  "ended",
  "error",
] as const;

export type VoiceConnectionStatus = (typeof voiceConnectionStatuses)[number];

export type VoiceTranscriptRole = "user" | "assistant";

export type VoiceTranscriptEntry = {
  id: string;
  role: VoiceTranscriptRole;
  text: string;
  createdAt: string;
};

export type VoiceSessionReview = {
  summaryAr: string;
  strengths: string[];
  corrections: Array<{
    original: string;
    corrected: string;
    explanationAr: string;
    category:
      | "grammar"
      | "meaning"
      | "word_choice"
      | "word_order"
      | "collocation"
      | "naturalness";
    severity: "minor" | "important";
  }>;
  reviewPoints: string[];
  nextPracticeAr: string;
};

export type VoiceUsageTotals = {
  inputTokens: number;
  inputTextTokens: number;
  inputAudioTokens: number;
  cachedInputTokens: number;
  cachedInputTextTokens: number;
  cachedInputAudioTokens: number;
  outputTokens: number;
  outputTextTokens: number;
  outputAudioTokens: number;
  totalTokens: number;
};

export type StartVoiceSessionRequest = {
  sdp: string;
  language: LearningLanguage;
};

export type StartVoiceSessionResponse = {
  sessionId: string;
  reservedSeconds: number;
  answerSdp: string;
};

export type RealtimeSessionSnapshot = {
  id?: string;
  model?: string;
  audio?: {
    input?: {
      transcription?: {
        model?: string;
      } | null;
    };
    output?: {
      voice?: string;
    };
  };
};

export type RealtimeResponseUsage = {
  input_tokens?: number;
  output_tokens?: number;
  total_tokens?: number;
  input_token_details?: {
    text_tokens?: number;
    audio_tokens?: number;
    cached_tokens?: number;
    cached_tokens_details?: {
      text_tokens?: number;
      audio_tokens?: number;
    };
  };
  output_token_details?: {
    text_tokens?: number;
    audio_tokens?: number;
  };
};

export type RealtimeServerEvent = {
  type?: string;
  event_id?: string;
  item_id?: string;
  transcript?: string;
  audio_start_ms?: number;
  audio_end_ms?: number;
  error?: {
    message?: string;
  };
  session?: RealtimeSessionSnapshot;
  response?: {
    status?: string;
    usage?: RealtimeResponseUsage | null;
  };
};
