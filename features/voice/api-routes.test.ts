import { beforeAll, describe, expect, mock, test } from "bun:test";

mock.module("server-only", () => ({}));

let startVoiceSession: typeof import("@/app/api/voice/session/route").POST;
let finalizeVoiceSession: typeof import("@/app/api/voice/session/finalize/route").POST;
let reviewVoiceSession: typeof import("@/app/api/voice/session/review/route").POST;

beforeAll(async () => {
  ({ POST: startVoiceSession } = await import("@/app/api/voice/session/route"));
  ({ POST: finalizeVoiceSession } =
    await import("@/app/api/voice/session/finalize/route"));
  ({ POST: reviewVoiceSession } = await import("@/app/api/voice/session/review/route"));
});

const startUrl = "http://localhost/api/voice/session";
const finalizeUrl = "http://localhost/api/voice/session/finalize";
const reviewUrl = "http://localhost/api/voice/session/review";

describe("voice session API boundaries", () => {
  test("rejects a cross-origin start request before touching providers", async () => {
    const response = await startVoiceSession(
      new Request(startUrl, {
        method: "POST",
        headers: {
          origin: "https://attacker.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({ sdp: "v=0 invalid", language: "de" }),
      }),
    );

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: "Cross-origin requests are not allowed.",
    });
  });

  test("rejects an oversized start request from its content length", async () => {
    const response = await startVoiceSession(
      new Request(startUrl, {
        method: "POST",
        headers: {
          "content-length": "250001",
          "content-type": "application/json",
        },
        body: "{}",
      }),
    );

    expect(response.status).toBe(413);
  });

  test("rejects an invalid start payload before authentication", async () => {
    const response = await startVoiceSession(
      new Request(startUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sdp: "not-an-sdp", language: "fr" }),
      }),
    );

    expect(response.status).toBe(400);
  });

  test("requires JSON for abandoned-session finalization", async () => {
    const response = await finalizeVoiceSession(
      new Request(finalizeUrl, {
        method: "POST",
        headers: { "content-type": "text/plain" },
        body: "invalid",
      }),
    );

    expect(response.status).toBe(415);
  });

  test("rejects an oversized finalization request", async () => {
    const response = await finalizeVoiceSession(
      new Request(finalizeUrl, {
        method: "POST",
        headers: {
          "content-length": "20001",
          "content-type": "application/json",
        },
        body: "{}",
      }),
    );

    expect(response.status).toBe(413);
  });

  test("rejects a cross-origin review request", async () => {
    const response = await reviewVoiceSession(
      new Request(reviewUrl, {
        method: "POST",
        headers: {
          origin: "https://attacker.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sessionId: "11111111-1111-4111-8111-111111111111",
        }),
      }),
    );

    expect(response.status).toBe(403);
  });

  test("rejects an invalid review request before authentication", async () => {
    const response = await reviewVoiceSession(
      new Request(reviewUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sessionId: "not-a-uuid" }),
      }),
    );

    expect(response.status).toBe(400);
  });

  test("rejects malformed finalization data before authentication", async () => {
    const response = await finalizeVoiceSession(
      new Request(finalizeUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sessionId: "not-a-uuid",
          endReason: "",
          usage: {},
          transcriptionSeconds: -1,
        }),
      }),
    );

    expect(response.status).toBe(400);
  });
});
