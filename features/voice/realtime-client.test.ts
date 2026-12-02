import { afterEach, describe, expect, test } from "bun:test";
import { disposeRealtimeConnection, requestVoiceSession } from "./realtime-client";

const originalFetch = globalThis.fetch;

function setFetch(
  implementation: (
    input: string | URL | Request,
    init?: RequestInit,
  ) => Promise<Response>,
) {
  globalThis.fetch = implementation as typeof fetch;
}

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("requestVoiceSession", () => {
  test("posts the SDP and accepts a valid session response", async () => {
    let capturedInput: string | URL | Request | undefined;
    let capturedInit: RequestInit | undefined;
    setFetch(async (input, init) => {
      capturedInput = input;
      capturedInit = init;
      return Response.json({
        sessionId: "session-1",
        reservedSeconds: 5,
        answerSdp: "v=0\r\nanswer",
      });
    });

    const controller = new AbortController();
    const result = await requestVoiceSession(
      { sdp: "v=0\r\noffer", language: "de" },
      controller.signal,
    );

    expect(result).toEqual({
      sessionId: "session-1",
      reservedSeconds: 5,
      answerSdp: "v=0\r\nanswer",
    });
    expect(capturedInput).toBe("/api/voice/session");
    expect(capturedInit).toMatchObject({
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      signal: controller.signal,
    });
    expect(JSON.parse(String(capturedInit?.body))).toEqual({
      sdp: "v=0\r\noffer",
      language: "de",
    });
  });

  test("surfaces a JSON error returned by the backend", async () => {
    setFetch(async () =>
      Response.json({ error: "Voice quota exhausted." }, { status: 429 }),
    );

    await expect(
      requestVoiceSession({ sdp: "v=0\r\noffer", language: "de" }),
    ).rejects.toThrow("Voice quota exhausted.");
  });

  test("uses the route-specific message when the endpoint is missing", async () => {
    setFetch(async () => new Response(null, { status: 404 }));

    await expect(
      requestVoiceSession({ sdp: "v=0\r\noffer", language: "de" }),
    ).rejects.toThrow("The voice backend route is not available yet.");
  });

  test("rejects a malformed successful response", async () => {
    setFetch(async () =>
      Response.json({
        sessionId: "session-1",
        reservedSeconds: "five",
        answerSdp: "v=0\r\nanswer",
      }),
    );

    await expect(
      requestVoiceSession({ sdp: "v=0\r\noffer", language: "de" }),
    ).rejects.toThrow("The voice backend returned an invalid session response.");
  });
});

describe("disposeRealtimeConnection", () => {
  test("closes WebRTC resources, stops tracks, and detaches audio", () => {
    let dataChannelClosed = 0;
    let peerConnectionClosed = 0;
    let stoppedTracks = 0;
    const dataChannel = {
      onopen: () => {},
      onclose: () => {},
      onerror: () => {},
      onmessage: () => {},
      readyState: "open",
      close: () => {
        dataChannelClosed += 1;
      },
    } as unknown as RTCDataChannel;
    const peerConnection = {
      ontrack: () => {},
      onconnectionstatechange: () => {},
      close: () => {
        peerConnectionClosed += 1;
      },
    } as unknown as RTCPeerConnection;
    const mediaStream = {
      getTracks: () => [
        { stop: () => (stoppedTracks += 1) },
        { stop: () => (stoppedTracks += 1) },
      ],
    } as unknown as MediaStream;
    const audioElement = {
      srcObject: mediaStream,
    } as unknown as HTMLAudioElement;

    disposeRealtimeConnection({
      peerConnection,
      dataChannel,
      mediaStream,
      audioElement,
    });

    expect(dataChannelClosed).toBe(1);
    expect(peerConnectionClosed).toBe(1);
    expect(stoppedTracks).toBe(2);
    expect(dataChannel.onopen).toBeNull();
    expect(dataChannel.onclose).toBeNull();
    expect(dataChannel.onerror).toBeNull();
    expect(dataChannel.onmessage).toBeNull();
    expect(peerConnection.ontrack).toBeNull();
    expect(peerConnection.onconnectionstatechange).toBeNull();
    expect(audioElement.srcObject).toBeNull();
  });

  test("does not close a data channel that is already closed", () => {
    let closeCalls = 0;
    const dataChannel = {
      onopen: null,
      onclose: null,
      onerror: null,
      onmessage: null,
      readyState: "closed",
      close: () => {
        closeCalls += 1;
      },
    } as unknown as RTCDataChannel;

    disposeRealtimeConnection({
      peerConnection: null,
      dataChannel,
      mediaStream: null,
      audioElement: null,
    });

    expect(closeCalls).toBe(0);
  });
});
