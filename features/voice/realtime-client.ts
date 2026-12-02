import type { StartVoiceSessionRequest, StartVoiceSessionResponse } from "./types";

function isStartVoiceSessionResponse(
  value: unknown,
): value is StartVoiceSessionResponse {
  if (!value || typeof value !== "object") return false;

  const response = value as Record<string, unknown>;
  return (
    typeof response.sessionId === "string" &&
    typeof response.reservedSeconds === "number" &&
    Number.isFinite(response.reservedSeconds) &&
    typeof response.answerSdp === "string"
  );
}

async function readErrorMessage(response: Response) {
  if (response.status === 404) {
    return "The voice backend route is not available yet.";
  }

  const contentType = response.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    const body = (await response.json().catch(() => null)) as {
      error?: unknown;
    } | null;
    if (typeof body?.error === "string") return body.error;
  }

  return `Could not start the voice session (${response.status}).`;
}

export async function requestVoiceSession(
  request: StartVoiceSessionRequest,
  signal?: AbortSignal,
) {
  const response = await fetch("/api/voice/session", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    cache: "no-store",
    credentials: "same-origin",
    body: JSON.stringify(request),
    signal,
  });

  if (!response.ok) {
    throw new Error(await readErrorMessage(response));
  }

  const result: unknown = await response.json();
  if (!isStartVoiceSessionResponse(result)) {
    throw new Error("The voice backend returned an invalid session response.");
  }

  return result;
}

export function waitForIceGathering(peerConnection: RTCPeerConnection) {
  if (peerConnection.iceGatheringState === "complete") {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    const timeout = window.setTimeout(finish, 8_000);

    function finish() {
      window.clearTimeout(timeout);
      peerConnection.removeEventListener("icegatheringstatechange", handleChange);
      resolve();
    }

    function handleChange() {
      if (peerConnection.iceGatheringState === "complete") finish();
    }

    peerConnection.addEventListener("icegatheringstatechange", handleChange);
  });
}

export function createRealtimeTransport(
  mediaStream: MediaStream,
  audioElement: HTMLAudioElement | null,
  handlers: {
    onMessage: (message: MessageEvent<string>) => void;
    onClose: () => void;
    onError: () => void;
    onConnectionFailure: () => void;
  },
) {
  const peerConnection = new RTCPeerConnection();
  peerConnection.ontrack = (event) => {
    if (!audioElement) return;
    audioElement.srcObject = event.streams[0] ?? null;
    void audioElement.play().catch(() => {});
  };
  peerConnection.onconnectionstatechange = () => {
    if (peerConnection.connectionState === "failed") {
      handlers.onConnectionFailure();
    }
  };

  mediaStream.getTracks().forEach((track) => {
    peerConnection.addTrack(track, mediaStream);
  });

  const dataChannel = peerConnection.createDataChannel("oai-events");
  dataChannel.onmessage = handlers.onMessage;
  dataChannel.onclose = handlers.onClose;
  dataChannel.onerror = handlers.onError;

  return { peerConnection, dataChannel };
}

export function disposeRealtimeConnection({
  peerConnection,
  dataChannel,
  mediaStream,
  audioElement,
}: {
  peerConnection: RTCPeerConnection | null;
  dataChannel: RTCDataChannel | null;
  mediaStream: MediaStream | null;
  audioElement: HTMLAudioElement | null;
}) {
  if (dataChannel) {
    dataChannel.onopen = null;
    dataChannel.onclose = null;
    dataChannel.onerror = null;
    dataChannel.onmessage = null;
    if (dataChannel.readyState !== "closed") dataChannel.close();
  }

  if (peerConnection) {
    peerConnection.ontrack = null;
    peerConnection.onconnectionstatechange = null;
    peerConnection.close();
  }

  mediaStream?.getTracks().forEach((track) => track.stop());
  if (audioElement) audioElement.srcObject = null;
}
