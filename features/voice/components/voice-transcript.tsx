"use client";

import { useEffect, useRef } from "react";
import { BookOpenText, Radio, UserRound, Volume2 } from "lucide-react";
import type { VoiceConnectionStatus, VoiceTranscriptEntry } from "../types";

export function VoiceTranscript({
  entries,
  status,
}: {
  entries: VoiceTranscriptEntry[];
  status: VoiceConnectionStatus;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const isLive = status === "active";

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || entries.length === 0) return;

    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.scrollTo({
      top: viewport.scrollHeight,
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }, [entries.length]);

  return (
    <section className="overflow-hidden">
      <header className="flex items-start justify-between gap-4 border-b border-[var(--line)] px-5 py-5 sm:px-6">
        <div>
          <p className="eyebrow">Session transcript</p>
          <h2 className="mt-1 text-lg font-black tracking-[-.02em]">
            Conversation record
          </h2>
        </div>

        <div
          className={`mt-0.5 inline-flex shrink-0 items-center gap-2 rounded-full border px-2.5 py-1.5 text-[10px] font-black uppercase tracking-[.13em] ${
            isLive
              ? "border-[#355a50] bg-[#152a25] text-[var(--teal)]"
              : "border-[var(--line)] bg-[var(--panel-muted)] text-[var(--muted)]"
          }`}
        >
          {isLive ? (
            <>
              <Radio
                size={12}
                aria-hidden="true"
              />
              Live
            </>
          ) : (
            `${entries.length} ${entries.length === 1 ? "turn" : "turns"}`
          )}
        </div>
      </header>

      {entries.length > 0 ? (
        <div
          ref={viewportRef}
          className="min-h-[28rem] max-h-[34rem] overflow-y-auto overscroll-contain scroll-smooth px-5 py-2 sm:px-6"
          aria-live="polite"
          aria-label="Voice conversation transcript"
        >
          <div className="relative before:absolute before:bottom-9 before:left-[1.15rem] before:top-9 before:w-px before:bg-[linear-gradient(to_bottom,var(--blue-line),var(--line),#355a50)]">
            {entries.map((entry, index) => {
              const isUser = entry.role === "user";
              const isLatest = index === entries.length - 1;

              return (
                <article
                  key={entry.id}
                  className="group relative grid grid-cols-[2.35rem_minmax(0,1fr)] gap-3 py-4"
                >
                  <span
                    className={`relative z-10 grid size-[2.35rem] place-items-center rounded-full border shadow-[0_0_0_5px_var(--panel)] ${
                      isUser
                        ? "border-[var(--blue-line)] bg-[var(--blue-soft)] text-[var(--blue)]"
                        : "border-[#355a50] bg-[#152a25] text-[var(--teal)]"
                    }`}
                    aria-hidden="true"
                  >
                    {isUser ? <UserRound size={15} /> : <Volume2 size={15} />}
                  </span>

                  <div
                    className={`min-w-0 border-b pb-4 transition-colors group-last:border-b-0 group-last:pb-0 ${
                      isLatest ? "border-[var(--blue-line)]" : "border-[var(--line)]"
                    }`}
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <p
                        className={`text-[11px] font-black uppercase tracking-[.14em] ${
                          isUser ? "text-[var(--blue)]" : "text-[var(--teal)]"
                        }`}
                      >
                        {isUser ? "You" : "Wortweg"}
                      </p>
                      <span className="text-[10px] font-bold tabular-nums text-[var(--muted)]">
                        Turn {String(index + 1).padStart(2, "0")}
                      </span>
                      {isLatest && isLive && (
                        <span className="ml-auto flex items-center gap-1.5 text-[9px] font-black uppercase tracking-[.12em] text-[var(--lime)]">
                          <span className="size-1.5 animate-pulse rounded-full bg-current" />
                          Latest
                        </span>
                      )}
                    </div>
                    <p
                      className={`mt-2 whitespace-pre-wrap text-[15px] leading-7 ${
                        isUser
                          ? "font-semibold text-[var(--ink)]"
                          : "text-[var(--ink-soft)]"
                      }`}
                    >
                      {entry.text}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="relative min-h-[28rem] overflow-hidden px-5 py-6 sm:px-6">
          <div className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(to_bottom,transparent_0,transparent_35px,rgba(52,74,112,.17)_36px)]" />
          <div className="pointer-events-none absolute bottom-0 left-11 top-0 w-px bg-[var(--blue-line)]/55" />
          <div className="relative ml-9 flex min-h-[25rem] flex-col justify-center pl-5">
            <span className="grid size-11 place-items-center rounded-full border border-[var(--line)] bg-[var(--panel-muted)] text-[var(--blue)] shadow-[0_10px_30px_rgba(0,0,0,.18)]">
              <BookOpenText
                size={19}
                aria-hidden="true"
              />
            </span>
            <p className="mt-4 max-w-xs font-black tracking-[-.01em] text-[var(--ink)]">
              Your conversation will take shape here.
            </p>
            <p className="mt-1 max-w-xs text-sm leading-6 text-[var(--muted)]">
              Spoken turns are arranged in order so you can revisit the exchange without
              losing its rhythm.
            </p>
          </div>
        </div>
      )}

      <footer className="flex items-center gap-2 border-t border-[var(--line)] bg-[var(--panel-muted)]/55 px-5 py-3 text-[10px] font-bold uppercase tracking-[.11em] text-[var(--muted)] sm:px-6">
        <span className="size-1.5 rounded-full bg-[var(--amber)]" />
        Speech transcript may include recognition errors
      </footer>
    </section>
  );
}
