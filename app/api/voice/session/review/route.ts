import { NextResponse } from "next/server";
import { z } from "zod";
import { cefrLevels, learningLanguages } from "@/features/learning/types";
import { geminiModel } from "@/lib/ai/gemini-client";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import {
  generateVoiceSessionReview,
  parseVoiceSessionReview,
} from "@/features/voice/session-review";
import type { Json } from "@/lib/database.types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.strictObject({ sessionId: z.uuid() });
const maxRequestBytes = 2_000;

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

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return jsonError("Expected a JSON request.", 415);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > maxRequestBytes) {
    return jsonError("The review request is too large.", 413);
  }

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return jsonError("The review request is invalid.", 400);

  const client = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();

  if (userError || !user) {
    return jsonError("Your session expired. Please sign in again.", 401);
  }

  const { data: sources, error: sourceError } = await client.rpc(
    "get_voice_session_review_source",
    { p_session_id: parsed.data.sessionId },
  );
  const source = sources?.[0];

  if (sourceError) {
    console.error("Could not load the voice session for review.", sourceError);
    return jsonError("Could not load this voice session.", 500);
  }
  if (!source) return jsonError("Completed voice session not found.", 404);

  if (source.review_json) {
    const existing = parseVoiceSessionReview(source.review_json);
    return NextResponse.json(existing, {
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const language = learningLanguages.find((value) => value === source.language);
  if (!language) return jsonError("The session language is invalid.", 500);

  const { data: preference, error: preferenceError } = await client
    .from("user_language_preferences")
    .select("cefr_level")
    .eq("user_id", user.id)
    .eq("language", language)
    .maybeSingle();

  if (preferenceError) {
    console.error("Could not load the language level for review.", preferenceError);
    return jsonError("Could not prepare the session review.", 500);
  }

  const level = cefrLevels.find((value) => value === preference?.cefr_level);
  if (!level) return jsonError("Language level not found for this session.", 409);

  let review;
  try {
    review = await generateVoiceSessionReview({
      language,
      level,
      transcript: source.transcript_json,
    });
  } catch (error) {
    console.error("Voice session review generation failed.", error);
    if (error instanceof Error && error.message === "GEMINI_API_KEY is missing") {
      return jsonError("AI review is not configured yet.", 503);
    }
    return jsonError("Could not generate the session review.", 502);
  }

  const { data: saved, error: saveError } = await client.rpc(
    "save_voice_session_review",
    {
      p_session_id: parsed.data.sessionId,
      p_review_json: review as Json,
      p_review_model: geminiModel,
    },
  );

  if (saveError) {
    console.error("Could not save the voice session review.", saveError);
    return jsonError("The review was generated but could not be saved.", 500);
  }

  return NextResponse.json(parseVoiceSessionReview(saved), {
    headers: { "Cache-Control": "private, no-store" },
  });
}
