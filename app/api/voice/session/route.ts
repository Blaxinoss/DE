import { NextResponse } from "next/server";
import { z } from "zod";
import {
  createOpenAIRealtimeCall,
  createVoiceSafetyIdentifier,
  getOpenAIRealtimeSettings,
  OpenAIRealtimeCallError,
} from "@/features/voice/openai-realtime";
import { buildPersonalizedTutorInstructions } from "@/features/voice/tutor-instructions";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const maxRequestBytes = 250_000;

const sessionRequestSchema = z.strictObject({
  sdp: z
    .string()
    .min(20)
    .max(200_000)
    .refine((value) => value.trimStart().startsWith("v=0"), "Invalid SDP"),
  language: z.enum(["de", "en"]),
});

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
      },
    },
  );
}

/**
 *
 *
 * Real route for creating a new voice session.
 * @param request - The incoming HTTP request containing the SDP offer and language.
 * @returns A JSON response containing the session ID, reserved seconds, and the SDP answer from OpenAI Realtime.
 * **/
async function releaseReservation(
  client: Awaited<ReturnType<typeof createServerSupabaseClient>>,
  sessionId: string,
  endReason: string,
) {
  const { error } = await client.rpc("finalize_voice_session", {
    p_session_id: sessionId,
    p_status: "failed",
    p_end_reason: endReason,
  });

  if (error) {
    console.error("Could not release failed voice reservation.", {
      sessionId,
      code: error.code,
      message: error.message,
    });
  }
}

function reservationError(message: string) {
  if (message.includes("Voice quota exhausted")) {
    return jsonError("You have no voice time remaining.", 429);
  }
  if (message.includes("A voice session is already open")) {
    return jsonError("You already have an open voice session.", 409);
  }
  if (message.includes("Authentication required")) {
    return jsonError("Your session expired. Please sign in again.", 401);
  }

  return jsonError("Could not reserve your voice time. Please try again.", 500);
}

export async function POST(request: Request) {
  const requestOrigin = request.headers.get("origin");
  if (requestOrigin && requestOrigin !== new URL(request.url).origin) {
    return jsonError("Cross-origin requests are not allowed.", 403);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > maxRequestBytes) {
    return jsonError("The voice connection request is too large.", 413);
  }

  if (!request.headers.get("content-type")?.includes("application/json")) {
    return jsonError("Expected a JSON request.", 415);
  }

  const body: unknown = await request.json().catch(() => null);
  const parsed = sessionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonError("The voice connection request is invalid.", 400);
  }

  const client = await createServerSupabaseClient();
  const {
    data: { user },
    error: userError,
  } = await client.auth.getUser();

  if (userError || !user) {
    return jsonError("Your session expired. Please sign in again.", 401);
  }

  let settings: ReturnType<typeof getOpenAIRealtimeSettings>;
  try {
    settings = getOpenAIRealtimeSettings();
  } catch (error) {
    console.error("OpenAI Realtime is not configured.", error);
    return jsonError("Voice conversations are not configured yet.", 503);
  }

  let instructions: string;
  try {
    instructions = await buildPersonalizedTutorInstructions(
      client,
      user.id,
      parsed.data.language,
    );
  } catch (error) {
    if (error instanceof Error && error.message === "VOICE_LEVEL_REQUIRED") {
      return jsonError(
        "Choose your language level before starting voice practice.",
        409,
      );
    }

    console.error("Could not prepare the personalized voice tutor.", error);
    return jsonError("Could not prepare your voice tutor. Please try again.", 500);
  }

  const { data: reservations, error: reservationFailure } = await client.rpc(
    "start_voice_session",
    { p_language: parsed.data.language },
  );

  if (reservationFailure) {
    return reservationError(reservationFailure.message);
  }

  const reservation = reservations[0];
  if (!reservation) {
    return jsonError("Could not reserve your voice time. Please try again.", 500);
  }

  try {
    const { answerSdp } = await createOpenAIRealtimeCall({
      sdp: parsed.data.sdp,
      language: parsed.data.language,
      instructions,
      safetyIdentifier: createVoiceSafetyIdentifier(user.id),
      settings,
    });

    if (request.signal.aborted) {
      await releaseReservation(
        client,
        reservation.session_id,
        "client_disconnected_during_setup",
      );
      return new NextResponse(null, { status: 499 });
    }

    return NextResponse.json(
      {
        sessionId: reservation.session_id,
        reservedSeconds: reservation.reserved_seconds,
        answerSdp,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      },
    );
  } catch (error) {
    await releaseReservation(
      client,
      reservation.session_id,
      "provider_session_creation_failed",
    );

    if (error instanceof OpenAIRealtimeCallError) {
      console.error("OpenAI Realtime call creation failed.", {
        status: error.providerStatus,
        requestId: error.providerRequestId,
        details: error.providerDetails,
        message: error.message,
      });
    } else {
      console.error("Voice session creation failed.", error);
    }

    return jsonError("Could not connect your voice tutor. Please try again.", 502);
  }
}
