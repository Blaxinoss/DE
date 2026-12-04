"use client";

import { useEffect, useRef, useState } from "react";
import type { LearningLanguage } from "@/features/learning/types";
import {
  createRealtimeTransport,
  disposeRealtimeConnection,
  requestVoiceSession,
  waitForIceGathering,
} from "./realtime-client";
import type {
  RealtimeServerEvent,
  VoiceConnectionStatus,
  VoiceSessionReview,
  VoiceTranscriptEntry,
  VoiceUsageTotals,
} from "./types";
import { addVoiceUsage, emptyVoiceUsage } from "./usage";
import { voiceRepository } from "./voice-repository";

type EndReason = "user_hangup" | "quota_exhausted" | "provider_closed";

function eventTranscriptId(event: RealtimeServerEvent, role: "user" | "assistant") {
  return event.item_id ?? event.event_id ?? `${role}-${crypto.randomUUID()}`;
}

function errorMessage(reason: unknown, fallback: string) {
  if (reason instanceof DOMException && reason.name === "NotAllowedError") {
    return "Microphone access was denied. Allow it in your browser and try again.";
  }
  if (reason instanceof DOMException && reason.name === "NotFoundError") {
    return "No microphone was found on this device.";
  }
  return reason instanceof Error ? reason.message : fallback;
}

export function useVoiceSession(language: LearningLanguage) {
  const [status, setStatus] = useState<VoiceConnectionStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isResponseInProgress, setIsResponseInProgress] = useState(false);
  const [availableSeconds, setAvailableSeconds] = useState<number | null>(null);
  const [secondsRemaining, setSecondsRemaining] = useState<number | null>(null);
  const [transcript, setTranscript] = useState<VoiceTranscriptEntry[]>([]);
  const [review, setReview] = useState<VoiceSessionReview | null>(null);
  const [isReviewLoading, setIsReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [completedSessionId, setCompletedSessionId] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement>(null);
  const peerConnectionRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const connectionAbortRef = useRef<AbortController | null>(null);
  const databaseSessionIdRef = useRef<string | null>(null);
  const usageRef = useRef<VoiceUsageTotals>({ ...emptyVoiceUsage });
  const transcriptionSecondsRef = useRef(0);
  const speechStartedAtMsRef = useRef<number | null>(null);
  const transcriptRef = useRef<VoiceTranscriptEntry[]>([]);
  const reservedSecondsRef = useRef(0);
  const startedAtRef = useRef<number | null>(null);
  const activationInFlightRef = useRef(false);
  const responseInProgressRef = useRef(false);
  const outputAudioPlayingRef = useRef(false);
  const statusRef = useRef<VoiceConnectionStatus>("idle");
  const reviewSessionIdRef = useRef<string | null>(null);
  function updateStatus(nextStatus: VoiceConnectionStatus) {
    statusRef.current = nextStatus;
    setStatus(nextStatus);
  }

  function syncTutorActivity() {
    setIsResponseInProgress(
      responseInProgressRef.current || outputAudioPlayingRef.current,
    );
  }

  function cleanupConnections() {
    connectionAbortRef.current?.abort();
    connectionAbortRef.current = null;

    disposeRealtimeConnection({
      peerConnection: peerConnectionRef.current,
      dataChannel: dataChannelRef.current,
      mediaStream: mediaStreamRef.current,
      audioElement: audioRef.current,
    });
    peerConnectionRef.current = null;
    dataChannelRef.current = null;
    mediaStreamRef.current = null;
    responseInProgressRef.current = false;
    outputAudioPlayingRef.current = false;
  }

  async function finalizeDatabaseSession(
    finalStatus: "completed" | "failed",
    endReason: string,
  ) {
    const sessionId = databaseSessionIdRef.current;
    if (!sessionId) return null;

    const result = await voiceRepository.finalizeSession({
      sessionId,
      status: finalStatus,
      endReason,
      usage: usageRef.current,
      transcript: transcriptRef.current,
      transcriptionSeconds: transcriptionSecondsRef.current,
    });

    databaseSessionIdRef.current = null;
    setAvailableSeconds(result.remaining_seconds);
    setSecondsRemaining(result.remaining_seconds);
    return { ...result, sessionId };
  }

  async function createSessionReview(sessionId: string) {
    reviewSessionIdRef.current = sessionId;
    setIsReviewLoading(true);
    setReviewError(null);

    try {
      const nextReview = await voiceRepository.createSessionReview(sessionId);
      if (reviewSessionIdRef.current === sessionId) setReview(nextReview);
    } catch (reason) {
      if (reviewSessionIdRef.current === sessionId) {
        setReviewError(errorMessage(reason, "Could not generate the session review."));
      }
    } finally {
      if (reviewSessionIdRef.current === sessionId) setIsReviewLoading(false);
    }
  }

  function appendTranscript(entry: VoiceTranscriptEntry) {
    if (transcriptRef.current.some((item) => item.id === entry.id)) return;
    transcriptRef.current = [...transcriptRef.current, entry];
    setTranscript(transcriptRef.current);
  }

  async function failActiveConnection(reason: unknown, endReason: string) {
    await terminateSession(
      "failed",
      endReason,
      errorMessage(reason, "The voice connection failed."),
    );
  }

  async function activateFromEvent(event: RealtimeServerEvent) {
    if (activationInFlightRef.current || statusRef.current === "active") return;

    const sessionId = databaseSessionIdRef.current;
    const providerSessionId = event.session?.id;
    const model = event.session?.model;
    const voice = event.session?.audio?.output?.voice;
    if (!sessionId || !providerSessionId || !model || !voice) {
      await failActiveConnection(
        new Error("OpenAI returned incomplete voice session details."),
        "invalid_provider_session",
      );
      return;
    }

    activationInFlightRef.current = true;
    try {
      const activated = await voiceRepository.activateSession({
        sessionId,
        providerSessionId,
        model,
        voice,
        transcriptionModel: event.session?.audio?.input?.transcription?.model,
      });
      if (
        statusRef.current === "ending" ||
        databaseSessionIdRef.current !== sessionId
      ) {
        return;
      }
      const providerStartedAt = Date.parse(activated.started_at);
      startedAtRef.current = Number.isFinite(providerStartedAt)
        ? providerStartedAt
        : Date.now();
      reservedSecondsRef.current = activated.reserved_seconds;
      setSecondsRemaining(activated.reserved_seconds);
      setError(null);
      updateStatus("active");
    } catch (reason) {
      if (databaseSessionIdRef.current !== sessionId) return;
      await failActiveConnection(reason, "database_activation_failed");
    } finally {
      activationInFlightRef.current = false;
    }
  }

  function handleRealtimeMessage(message: MessageEvent<string>) {
    let event: RealtimeServerEvent;
    try {
      event = JSON.parse(message.data) as RealtimeServerEvent;
    } catch {
      return;
    }

    switch (event.type) {
      case "session.created":
        void activateFromEvent(event);
        break;
      case "response.created":
        responseInProgressRef.current = true;
        syncTutorActivity();
        break;
      case "response.done":
        usageRef.current = addVoiceUsage(usageRef.current, event.response?.usage);
        responseInProgressRef.current = false;
        syncTutorActivity();
        break;
      case "output_audio_buffer.started":
        outputAudioPlayingRef.current = true;
        syncTutorActivity();
        break;
      case "output_audio_buffer.stopped":
      case "output_audio_buffer.cleared":
        outputAudioPlayingRef.current = false;
        syncTutorActivity();
        break;
      case "input_audio_buffer.speech_started":
        speechStartedAtMsRef.current = event.audio_start_ms ?? null;
        break;
      case "input_audio_buffer.speech_stopped":
        if (
          speechStartedAtMsRef.current !== null &&
          typeof event.audio_end_ms === "number" &&
          event.audio_end_ms >= speechStartedAtMsRef.current
        ) {
          transcriptionSecondsRef.current +=
            (event.audio_end_ms - speechStartedAtMsRef.current) / 1_000;
        }
        speechStartedAtMsRef.current = null;
        break;
      case "conversation.item.input_audio_transcription.completed":
        if (event.transcript?.trim()) {
          appendTranscript({
            id: eventTranscriptId(event, "user"),
            role: "user",
            text: event.transcript.trim(),
            createdAt: new Date().toISOString(),
          });
        }
        break;
      case "response.output_audio_transcript.done":
        if (event.transcript?.trim()) {
          appendTranscript({
            id: eventTranscriptId(event, "assistant"),
            role: "assistant",
            text: event.transcript.trim(),
            createdAt: new Date().toISOString(),
          });
        }
        break;
      case "error":
        if (statusRef.current === "ending") break;
        void failActiveConnection(
          new Error(event.error?.message ?? "OpenAI reported a realtime error."),
          "provider_error",
        );
        break;
    }
  }

  async function start() {
    if (!["idle", "ended", "error"].includes(statusRef.current)) return;

    setError(null);
    setReview(null);
    setReviewError(null);
    setIsReviewLoading(false);
    setCompletedSessionId(null);
    reviewSessionIdRef.current = null;
    setTranscript([]);
    transcriptRef.current = [];
    usageRef.current = { ...emptyVoiceUsage };
    transcriptionSecondsRef.current = 0;
    speechStartedAtMsRef.current = null;
    startedAtRef.current = null;
    reservedSecondsRef.current = 0;
    databaseSessionIdRef.current = null;
    updateStatus("requesting_permission");

    const abortController = new AbortController();
    connectionAbortRef.current = abortController;

    try {
      const mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      if (abortController.signal.aborted) {
        mediaStream.getTracks().forEach((track) => track.stop());
        return;
      }
      mediaStreamRef.current = mediaStream;

      updateStatus("connecting");
      const { peerConnection, dataChannel } = createRealtimeTransport(
        mediaStream,
        audioRef.current,
        {
          onMessage: handleRealtimeMessage,
          onClose: () => {
            if (statusRef.current === "active") void end("provider_closed");
          },
          onError: () => {
            if (statusRef.current === "ending") return;
            void failActiveConnection(
              new Error("The realtime event channel failed."),
              "data_channel_error",
            );
          },
          onConnectionFailure: () => {
            void failActiveConnection(
              new Error("The WebRTC connection failed."),
              "webrtc_failed",
            );
          },
        },
      );
      peerConnectionRef.current = peerConnection;
      dataChannelRef.current = dataChannel;

      const offer = await peerConnection.createOffer();
      await peerConnection.setLocalDescription(offer);
      await waitForIceGathering(peerConnection);
      if (abortController.signal.aborted) return;

      const sdp = peerConnection.localDescription?.sdp;
      if (!sdp) throw new Error("The browser could not create an SDP offer.");

      const session = await requestVoiceSession(
        { sdp, language },
        abortController.signal,
      );
      if (abortController.signal.aborted) return;
      if (connectionAbortRef.current === abortController) {
        connectionAbortRef.current = null;
      }

      databaseSessionIdRef.current = session.sessionId;
      reservedSecondsRef.current = session.reservedSeconds;
      setSecondsRemaining(session.reservedSeconds);
      await peerConnection.setRemoteDescription({
        type: "answer",
        sdp: session.answerSdp,
      });
    } catch (reason) {
      if (reason instanceof DOMException && reason.name === "AbortError") return;
      await failActiveConnection(reason, "connection_setup_failed");
    }
  }

  async function terminateSession(
    finalStatus: "completed" | "failed",
    endReason: string,
    connectionError?: string,
  ) {
    if (["idle", "ended", "ending"].includes(statusRef.current)) return;

    updateStatus("ending");
    cleanupConnections();
    setIsMuted(false);
    setIsResponseInProgress(false);

    let finalizedSession: Awaited<ReturnType<typeof finalizeDatabaseSession>>;
    try {
      finalizedSession = await finalizeDatabaseSession(finalStatus, endReason);
    } catch (finalizeError) {
      setError(
        connectionError ??
          errorMessage(finalizeError, "The voice session could not be finalized."),
      );
      updateStatus("error");
      return;
    }

    setError(connectionError ?? null);
    updateStatus(connectionError ? "error" : "ended");

    if (finalStatus === "completed" && !connectionError && finalizedSession) {
      setCompletedSessionId(finalizedSession.sessionId);
    }

    if (
      finalStatus === "completed" &&
      !connectionError &&
      finalizedSession &&
      transcriptRef.current.some((entry) => entry.role === "user")
    ) {
      void createSessionReview(finalizedSession.sessionId);
    }
  }

  async function end(reason: EndReason = "user_hangup") {
    const wasActive = statusRef.current === "active";
    await terminateSession(
      wasActive ? "completed" : "failed",
      wasActive ? reason : "connection_cancelled",
    );
  }

  function toggleMute() {
    const audioTracks = mediaStreamRef.current?.getAudioTracks() ?? [];
    if (!audioTracks.length) return;
    const nextMuted = !isMuted;
    audioTracks.forEach((track) => {
      track.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
  }

  useEffect(() => {
    let cancelled = false;
    void voiceRepository
      .getRemainingSeconds()
      .then((remaining) => {
        if (!cancelled) setAvailableSeconds(remaining);
      })
      .catch((reason) => {
        if (!cancelled) {
          setError(errorMessage(reason, "Could not load voice availability."));
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (status !== "active" || startedAtRef.current === null) return;
    const updateCountdown = () => {
      const elapsed = Math.floor((Date.now() - startedAtRef.current!) / 1_000);
      const remaining = Math.max(0, reservedSecondsRef.current - elapsed);
      setSecondsRemaining(remaining);
      if (remaining === 0) void end("quota_exhausted");
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1_000);
    return () => window.clearInterval(timer);
  }, [status]);

  useEffect(() => {
    if (status !== "active") return;
    let cancelled = false;
    const sendHeartbeat = async () => {
      const sessionId = databaseSessionIdRef.current;
      if (!sessionId) return;
      try {
        const heartbeat = await voiceRepository.heartbeatSession({
          sessionId,
          transcript: transcriptRef.current,
          usage: usageRef.current,
          transcriptionSeconds: transcriptionSecondsRef.current,
        });
        if (cancelled || databaseSessionIdRef.current !== sessionId) return;
        const elapsed = Math.max(
          0,
          reservedSecondsRef.current - heartbeat.session_remaining_seconds,
        );
        startedAtRef.current = Date.now() - elapsed * 1_000;
        setSecondsRemaining(heartbeat.session_remaining_seconds);
        if (heartbeat.session_remaining_seconds === 0) {
          void end("quota_exhausted");
        }
      } catch {
        // A transient heartbeat failure must not tear down a healthy WebRTC call.
        // The database stale-session recovery is the final safety net.
      }
    };

    void sendHeartbeat();
    const timer = window.setInterval(() => void sendHeartbeat(), 15_000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [status]);

  useEffect(() => {
    const abandon = (endReason: "page_hidden" | "page_unmounted") => {
      const sessionId = databaseSessionIdRef.current;
      if (!sessionId || statusRef.current === "ending") return;
      databaseSessionIdRef.current = null;
      void voiceRepository
        .abandonSession({
          sessionId,
          endReason,
          usage: usageRef.current,
          transcriptionSeconds: transcriptionSecondsRef.current,
        })
        .catch(() => {
          // The heartbeat timeout will recover the reservation if this request dies.
        });
    };

    const abandonOnPageExit = () => abandon("page_hidden");
    window.addEventListener("pagehide", abandonOnPageExit);
    return () => {
      window.removeEventListener("pagehide", abandonOnPageExit);
      abandon("page_unmounted");
      cleanupConnections();
    };
  }, []);

  return {
    status,
    error,
    isMuted,
    isResponseInProgress,
    availableSeconds,
    secondsRemaining,
    transcript,
    review,
    isReviewLoading,
    reviewError,
    completedSessionId,
    audioRef,
    start,
    end,
    toggleMute,
  };
}
