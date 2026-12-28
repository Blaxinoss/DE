"use client";

import { useState } from "react";
import {
  AudioLines,
  Clock3,
  Headphones,
  LoaderCircle,
  Mic,
  MicOff,
  PhoneOff,
  RotateCcw,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import {
  getUserLanguageLevel,
  type SetUserLanguageLevelResult,
} from "@/features/learning/language-preference-actions";
import type { CEFRLevel, LearningLanguage } from "@/features/learning/types";
import { languageDetails } from "@/features/learning/language-config";
import type { VoiceConnectionStatus } from "../types";
import { useVoiceSession } from "../use-voice-session";
import { VoiceLevelDialog } from "./voice-level-dialog";
import { VoiceSessionReview } from "./voice-session-review";
import { VoiceTranscript } from "./voice-transcript";
import { VoiceSessionRatingDialog } from "./voice-session-rating-dialog";

const statusCopy: Record<VoiceConnectionStatus, { label: string; detail: string }> = {
  idle: {
    label: "Ready when you are",
    detail: "Your microphone stays off until you select Talk now.",
  },
  requesting_permission: {
    label: "Waiting for microphone",
    detail: "Allow microphone access in your browser to start the conversation.",
  },
  connecting: {
    label: "Connecting your tutor",
    detail: "Setting up your private live voice conversation.",
  },
  active: {
    label: "Conversation live",
    detail: "Speak naturally. You can interrupt the tutor at any time.",
  },
  ending: {
    label: "Saving your session",
    detail: "Saving the session duration and transcript.",
  },
  ended: {
    label: "Session complete",
    detail: "Your practice session was saved.",
  },
  error: {
    label: "Could not connect",
    detail: "Nothing is being recorded. Check the message below and try again.",
  },
};

function formatDuration(value: number | null) {
  if (value === null) return "--:--";
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function VoiceSessionScreen({
  language,
  saveLanguageLevel,
}: {
  language: LearningLanguage;
  saveLanguageLevel(level: CEFRLevel): Promise<SetUserLanguageLevelResult>;
}) {
  const [checkingLevel, setCheckingLevel] = useState(false);
  const [showLevelDialog, setShowLevelDialog] = useState(false);
  const [dismissedRatingSessionId, setDismissedRatingSessionId] = useState<
    string | null
  >(null);
  const details = languageDetails[language];
  const session = useVoiceSession(language);
  const copy = statusCopy[session.status];
  const active = session.status === "active";
  const busy = ["requesting_permission", "connecting", "ending"].includes(
    session.status,
  );
  const displayedSeconds = active ? session.secondsRemaining : session.availableSeconds;

  async function start() {
    if (checkingLevel) return;

    setCheckingLevel(true);
    const result = await getUserLanguageLevel(language);
    setCheckingLevel(false);

    if (!result.ok) {
      toast.error("Could not check your level", {
        description: "Try again before starting the conversation.",
      });
      return;
    }

    if (!result.level) {
      setShowLevelDialog(true);
      return;
    }

    await session.start();
  }

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,.65fr)]">
      <section className="surface overflow-hidden">
        <div className="relative border-b border-[var(--line)] px-5 py-5 sm:px-6">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_8%_0%,rgba(113,136,232,.14),transparent_23rem)]" />
          <div className="relative flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 items-start gap-3.5">
              <span
                className={`grid size-11 shrink-0 place-items-center rounded-xl border ${
                  active
                    ? "border-[#355a50] bg-[#152a25] text-[var(--teal)]"
                    : session.status === "error"
                      ? "border-[#70464d] bg-[var(--danger-soft)] text-[var(--danger)]"
                      : "border-[var(--blue-line)] bg-[var(--blue-soft)] text-[var(--blue)]"
                }`}
              >
                {busy ? (
                  <LoaderCircle
                    className="animate-spin"
                    size={20}
                  />
                ) : active ? (
                  <AudioLines
                    className={session.isResponseInProgress ? "animate-pulse" : ""}
                    size={21}
                  />
                ) : (
                  <Mic size={20} />
                )}
              </span>

              <div className="min-w-0">
                <p
                  className={`flex items-center gap-2 text-xs font-black uppercase tracking-[.13em] ${
                    active
                      ? "text-[var(--teal)]"
                      : session.status === "error"
                        ? "text-[var(--danger)]"
                        : "text-[var(--blue)]"
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full bg-current ${active ? "animate-pulse" : ""}`}
                  />
                  {copy.label}
                </p>
                <p
                  className="mt-1 max-w-xl text-sm leading-6 text-[var(--muted)]"
                  lang="en"
                >
                  {copy.detail}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 lg:justify-end">
              <div className="mr-1 border-r border-[var(--line)] pr-4">
                <p className="text-[9px] font-black uppercase tracking-[.15em] text-[var(--muted)]">
                  {active ? "Remaining" : "Available"}
                </p>
                <p className="mt-0.5 text-2xl font-black tracking-[-.05em] tabular-nums text-[var(--ink)]">
                  {formatDuration(displayedSeconds)}
                </p>
              </div>

              {active ? (
                <>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={session.toggleMute}
                  >
                    {session.isMuted ? <Mic size={18} /> : <MicOff size={18} />}
                    {session.isMuted ? "Unmute" : "Mute"}
                  </button>
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[var(--danger)] px-4 py-2.5 text-sm font-extrabold text-[#291316] transition hover:-translate-y-0.5 hover:bg-[#f3a49c] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[#f5b7b1]"
                    onClick={() => void session.end()}
                  >
                    <PhoneOff size={18} />
                    End session
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn-primary min-w-36"
                  onClick={() => void start()}
                  disabled={busy || checkingLevel || session.availableSeconds === 0}
                >
                  {checkingLevel ? (
                    <LoaderCircle
                      className="animate-spin"
                      size={18}
                    />
                  ) : session.status === "ended" || session.status === "error" ? (
                    <RotateCcw size={18} />
                  ) : (
                    <Mic size={18} />
                  )}
                  {session.status === "ended" || session.status === "error"
                    ? "Try again"
                    : "Talk now"}
                </button>
              )}
            </div>
          </div>

          {session.error && (
            <div
              role="alert"
              className="relative mt-4 rounded-xl border border-[#70464d] bg-[var(--danger-soft)] px-4 py-3 text-sm font-semibold leading-6 text-[#f2b1ab]"
            >
              {session.error}
            </div>
          )}
        </div>

        <VoiceTranscript
          entries={session.transcript}
          status={session.status}
        />

        <audio
          ref={session.audioRef}
          autoPlay
          className="sr-only"
        />
      </section>

      <aside className="grid content-start gap-5">
        <section className="surface p-5 sm:p-6">
          <p className="eyebrow">Session setup</p>
          <div className="mt-5 grid gap-3">
            <div className="surface-muted flex items-center gap-3 p-4">
              <span className="grid size-10 place-items-center rounded-xl bg-[var(--blue-soft)] text-[var(--blue)]">
                <Headphones size={19} />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[.12em] text-[var(--muted)]">
                  Practice language
                </p>
                <p className="mt-1 font-black">{details.nativeName}</p>
              </div>
            </div>
            <div className="surface-muted flex items-center gap-3 p-4">
              <span className="grid size-10 place-items-center rounded-xl bg-[var(--lime-soft)] text-[var(--lime)]">
                <Clock3 size={19} />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[.12em] text-[var(--muted)]">
                  Available voice time
                </p>
                <p className="mt-1 font-black">{formatDuration(displayedSeconds)}</p>
              </div>
            </div>
            <div className="surface-muted flex items-center gap-3 p-4">
              <span className="grid size-10 place-items-center rounded-xl bg-[#17352f] text-[var(--teal)]">
                <ShieldCheck size={19} />
              </span>
              <div>
                <p className="text-xs font-bold uppercase tracking-[.12em] text-[var(--muted)]">
                  Connection
                </p>
                <p className="mt-1 font-black">Private WebRTC</p>
              </div>
            </div>
          </div>
        </section>
      </aside>

      <VoiceSessionReview
        review={session.review}
        loading={session.isReviewLoading}
        error={session.reviewError}
      />

      <VoiceSessionRatingDialog
        open={
          Boolean(session.completedSessionId) &&
          session.completedSessionId !== dismissedRatingSessionId
        }
        sessionId={session.completedSessionId}
        onClose={() => setDismissedRatingSessionId(session.completedSessionId)}
      />

      <VoiceLevelDialog
        open={showLevelDialog}
        language={language}
        onClose={() => setShowLevelDialog(false)}
        onSave={saveLanguageLevel}
        onSaved={() => {
          setShowLevelDialog(false);
          void session.start();
        }}
      />
    </div>
  );
}
