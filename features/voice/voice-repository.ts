import type { Json } from "@/lib/database.types";
import {
  createBrowserSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/supabase/browser";
import type {
  VoiceSessionReview,
  VoiceTranscriptEntry,
  VoiceUsageTotals,
} from "./types";

type ActivateVoiceSessionInput = {
  sessionId: string;
  providerSessionId: string;
  model: string;
  voice: string;
  transcriptionModel?: string;
};
type HeartbeatVoiceSessionInput = Omit<
  FinalizeVoiceSessionInput,
  "status" | "endReason"
>;
type FinalizeVoiceSessionInput = {
  sessionId: string;
  status: "completed" | "failed" | "abandoned";
  endReason: string;
  usage: VoiceUsageTotals;
  transcript: VoiceTranscriptEntry[];
  transcriptionSeconds?: number;
};

type AbandonVoiceSessionInput = Omit<
  FinalizeVoiceSessionInput,
  "status" | "transcript"
>;

type SubmitVoiceSessionFeedbackInput = {
  sessionId: string;
  rating: number;
  feedback: string | null;
};

function getClient() {
  if (!isSupabaseConfigured) {
    throw new Error("Supabase is not configured for voice sessions.");
  }

  return createBrowserSupabaseClient();
}

export const voiceRepository = {
  async getRemainingSeconds() {
    const { data, error } = await getClient().rpc("get_remaining_seconds");
    if (error) throw new Error(error.message);
    return data;
  },

  async activateSession(input: ActivateVoiceSessionInput) {
    const { data, error } = await getClient().rpc("activate_voice_session", {
      p_session_id: input.sessionId,
      p_provider_session_id: input.providerSessionId,
      p_model: input.model,
      p_voice: input.voice,
      ...(input.transcriptionModel
        ? { p_transcription_model: input.transcriptionModel }
        : {}),
    });

    if (error) throw new Error(error.message);
    const session = data[0];
    if (!session) throw new Error("The voice session could not be activated.");
    return session;
  },

  async heartbeatSession(input: HeartbeatVoiceSessionInput) {
    const { data, error } = await getClient().rpc("heartbeat_voice_session", {
      p_session_id: input.sessionId,
      p_input_tokens: input.usage.inputTokens,
      p_input_text_tokens: input.usage.inputTextTokens,
      p_input_audio_tokens: input.usage.inputAudioTokens,
      p_cached_input_tokens: input.usage.cachedInputTokens,
      p_cached_input_text_tokens: input.usage.cachedInputTextTokens,
      p_cached_input_audio_tokens: input.usage.cachedInputAudioTokens,
      p_output_tokens: input.usage.outputTokens,
      p_output_text_tokens: input.usage.outputTextTokens,
      p_output_audio_tokens: input.usage.outputAudioTokens,
      p_total_tokens: input.usage.totalTokens,
      p_transcription_seconds: input.transcriptionSeconds ?? 0,
      p_transcript_json: input.transcript as Json,
    });

    if (error) throw new Error(error.message);

    const heartbeat = data[0];

    if (!heartbeat) throw new Error("The voice heartbeat was not recorded.");

    return heartbeat;
  },
  async finalizeSession(input: FinalizeVoiceSessionInput) {
    const { data, error } = await getClient().rpc("finalize_voice_session", {
      p_session_id: input.sessionId,
      p_status: input.status,
      p_end_reason: input.endReason,
      p_input_tokens: input.usage.inputTokens,
      p_input_text_tokens: input.usage.inputTextTokens,
      p_input_audio_tokens: input.usage.inputAudioTokens,
      p_cached_input_tokens: input.usage.cachedInputTokens,
      p_cached_input_text_tokens: input.usage.cachedInputTextTokens,
      p_cached_input_audio_tokens: input.usage.cachedInputAudioTokens,
      p_output_tokens: input.usage.outputTokens,
      p_output_text_tokens: input.usage.outputTextTokens,
      p_output_audio_tokens: input.usage.outputAudioTokens,
      p_total_tokens: input.usage.totalTokens,
      p_transcription_seconds: input.transcriptionSeconds ?? 0,
      p_transcript_json: input.transcript as Json,
    });

    if (error) throw new Error(error.message);
    const session = data[0];
    if (!session) throw new Error("The voice session could not be finalized.");
    return session;
  },

  async createSessionReview(sessionId: string): Promise<VoiceSessionReview> {
    const response = await fetch("/api/voice/session/review", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      body: JSON.stringify({ sessionId }),
    });
    const body: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      const message =
        body &&
        typeof body === "object" &&
        "error" in body &&
        typeof body.error === "string"
          ? body.error
          : "Could not generate the session review.";
      throw new Error(message);
    }

    return body as VoiceSessionReview;
  },

  async submitSessionFeedback(input: SubmitVoiceSessionFeedbackInput) {
    const { error } = await getClient().from("voice_session_feedback").insert({
      session_id: input.sessionId,
      rating: input.rating,
      feedback: input.feedback,
    });

    if (error) throw new Error(error.message);
  },

  abandonSession(input: AbandonVoiceSessionInput) {
    return fetch("/api/voice/session/finalize", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      cache: "no-store",
      keepalive: true,
      body: JSON.stringify({
        sessionId: input.sessionId,
        endReason: input.endReason,
        usage: input.usage,
        transcriptionSeconds: input.transcriptionSeconds ?? 0,
      }),
    });
  },
};
