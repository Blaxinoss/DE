"use client";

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
  Sparkles,
} from "lucide-react";
import type { LearningLanguage } from "@/features/learning/types";
import { languageDetails } from "@/features/learning/language-config";
import type { VoiceConnectionStatus } from "../types";
import { useVoiceSession } from "../use-voice-session";

const statusCopy: Record<VoiceConnectionStatus, { label: string; detail: string }> = {
  idle: {
    label: "Ready when you are",
    detail: "Your microphone stays off until you press Talk now.",
  },
  requesting_permission: {
    label: "Waiting for microphone",
    detail: "Allow microphone access in your browser to continue.",
  },
  connecting: {
    label: "Connecting your tutor",
    detail: "Preparing a private realtime voice session.",
  },
  active: {
    label: "Conversation live",
    detail: "Speak naturally. You can interrupt the tutor at any time.",
  },
  ending: {
    label: "Saving your session",
    detail: "Finalizing time, usage, and your conversation transcript.",
  },
  ended: {
    label: "Session complete",
    detail: "Your practice session has been saved.",
  },
  error: {
    label: "Could not connect",
    detail: "Nothing is recording. Review the message below and try again.",
  },
};

function formatDuration(value: number | null) {
  if (value === null) return "--:--";
  const minutes = Math.floor(value / 60);
  const seconds = value % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}

export function VoiceSessionScreen({ language }: { language: LearningLanguage }) {
  const details = languageDetails[language];
  const session = useVoiceSession(language);
  const copy = statusCopy[session.status];
  const active = session.status === "active";
  const busy = ["requesting_permission", "connecting", "ending"].includes(
    session.status,
  );
  const displayedSeconds = active ? session.secondsRemaining : session.availableSeconds;

  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.35fr)_minmax(280px,.65fr)]">
      <section className="surface relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-48 bg-[radial-gradient(circle_at_50%_0%,rgba(113,136,232,.2),transparent_68%)]" />
        <div className="relative flex min-h-[31rem] flex-col items-center justify-center text-center">
          <span
            className={`mb-6 inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-extrabold ${
              active
                ? "border-[#2f5d53] bg-[#17352f] text-[var(--teal)]"
                : session.status === "error"
                  ? "border-[#70464d] bg-[var(--danger-soft)] text-[var(--danger)]"
                  : "border-[var(--blue-line)] bg-[var(--blue-soft)] text-[var(--blue)]"
            }`}
          >
            <span
              className={`size-2 rounded-full bg-current ${active ? "animate-pulse" : ""}`}
            />
            {copy.label}
          </span>

          <div
            className={`relative grid size-36 place-items-center rounded-full border shadow-[0_24px_70px_rgba(0,0,0,.35)] transition sm:size-40 ${
              active
                ? "border-[#3b665c] bg-[radial-gradient(circle,#28493f,#14251f_68%)] text-[var(--teal)]"
                : "border-[#344a70] bg-[radial-gradient(circle,#263a63,#172238_68%)] text-[var(--blue)]"
            }`}
          >
            {busy ? (
              <LoaderCircle
                className="animate-spin"
                size={48}
                strokeWidth={1.8}
              />
            ) : active ? (
              <AudioLines
                className={session.isResponseInProgress ? "animate-pulse" : ""}
                size={52}
                strokeWidth={1.8}
              />
            ) : (
              <Mic
                size={50}
                strokeWidth={1.8}
              />
            )}
            {active && (
              <span className="absolute inset-[-10px] -z-10 animate-pulse rounded-full border border-[#356157]/45" />
            )}
          </div>

          <p className="mt-7 text-5xl font-black tracking-[-.06em] text-[var(--ink)] sm:text-6xl">
            {formatDuration(displayedSeconds)}
          </p>
          <p className="mt-2 max-w-md leading-7 text-[var(--muted)]">{copy.detail}</p>

          {session.error && (
            <div
              role="alert"
              className="mt-5 max-w-xl rounded-xl border border-[#70464d] bg-[var(--danger-soft)] px-4 py-3 text-sm font-semibold leading-6 text-[#f2b1ab]"
            >
              {session.error}
            </div>
          )}

          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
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
                className="btn-primary min-w-44"
                onClick={() => void session.start()}
                disabled={busy || session.availableSeconds === 0}
              >
                {session.status === "ended" || session.status === "error" ? (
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

          <audio
            ref={session.audioRef}
            autoPlay
            className="sr-only"
          />
        </div>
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

        <section className="surface p-5 sm:p-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <p className="eyebrow">Live transcript</p>
              <h2 className="mt-1 text-lg font-black">Conversation</h2>
            </div>
            <Sparkles
              size={20}
              className="text-[var(--amber)]"
            />
          </div>

          {session.transcript.length ? (
            <div
              className="mt-5 max-h-80 space-y-3 overflow-y-auto pr-1"
              aria-live="polite"
            >
              {session.transcript.map((entry) => (
                <div
                  key={entry.id}
                  className={`rounded-xl border p-3 text-sm leading-6 ${
                    entry.role === "user"
                      ? "ml-5 border-[var(--blue-line)] bg-[var(--blue-soft)]"
                      : "mr-5 border-[#355a50] bg-[#152a25]"
                  }`}
                >
                  <p className="mb-1 text-[10px] font-black uppercase tracking-[.14em] text-[var(--muted)]">
                    {entry.role === "user" ? "You" : "Wortweg tutor"}
                  </p>
                  <p>{entry.text}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="surface-muted mt-5 p-4 text-sm leading-6 text-[var(--muted)]">
              Your words and the tutor&apos;s replies will appear here once the
              conversation starts.
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
