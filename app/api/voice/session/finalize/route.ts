import { NextResponse } from "next/server";
import { z } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const usageSchema = z
  .object({
    inputTokens: z.number().int().nonnegative(),
    inputTextTokens: z.number().int().nonnegative(),
    inputAudioTokens: z.number().int().nonnegative(),
    cachedInputTokens: z.number().int().nonnegative(),
    cachedInputTextTokens: z.number().int().nonnegative(),
    cachedInputAudioTokens: z.number().int().nonnegative(),
    outputTokens: z.number().int().nonnegative(),
    outputTextTokens: z.number().int().nonnegative(),
    outputAudioTokens: z.number().int().nonnegative(),
    totalTokens: z.number().int().nonnegative(),
  })
  .strict();

const finalizeRequestSchema = z
  .object({
    sessionId: z.string().uuid(),
    endReason: z.string().trim().min(1).max(100),
    usage: usageSchema,
    transcriptionSeconds: z.number().nonnegative().finite().max(86_400),
  })
  .strict();

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: Request) {
  const requestOrigin = request.headers.get("origin");
  if (requestOrigin && requestOrigin !== new URL(request.url).origin) {
    return jsonError("Cross-origin requests are not allowed.", 403);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > 20_000) {
    return jsonError("The voice finalization request is too large.", 413);
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return jsonError("Expected a JSON request.", 415);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = finalizeRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("The voice finalization request is invalid.", 400);
  }

  const client = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();

  if (userError || !user) {
    return jsonError("Your session expired. Please sign in again.", 401);
  }

  const { data, error } = await client.rpc("finalize_voice_session", {
    p_session_id: parsed.data.sessionId,
    p_status: "abandoned",
    p_end_reason: parsed.data.endReason,
    p_input_tokens: parsed.data.usage.inputTokens,
    p_input_text_tokens: parsed.data.usage.inputTextTokens,
    p_input_audio_tokens: parsed.data.usage.inputAudioTokens,
    p_cached_input_tokens: parsed.data.usage.cachedInputTokens,
    p_cached_input_text_tokens: parsed.data.usage.cachedInputTextTokens,
    p_cached_input_audio_tokens: parsed.data.usage.cachedInputAudioTokens,
    p_output_tokens: parsed.data.usage.outputTokens,
    p_output_text_tokens: parsed.data.usage.outputTextTokens,
    p_output_audio_tokens: parsed.data.usage.outputAudioTokens,
    p_total_tokens: parsed.data.usage.totalTokens,
    p_transcription_seconds: parsed.data.transcriptionSeconds,
    p_transcript_json: [],
  });

  if (error) {
    console.error("Could not finalize abandoned voice session.", {
      sessionId: parsed.data.sessionId,
      code: error.code,
      message: error.message,
    });
    return jsonError("Could not finalize the voice session.", 500);
  }

  const finalized = data[0];
  if (!finalized) {
    return jsonError("Could not finalize the voice session.", 500);
  }

  return NextResponse.json(finalized, {
    headers: { "Cache-Control": "no-store" },
  });
}
