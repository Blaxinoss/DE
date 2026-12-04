"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import {
  Check,
  LoaderCircle,
  MessageSquareText,
  Send,
  Sparkles,
  Star,
  X,
} from "lucide-react";
import { voiceRepository } from "../voice-repository";

const ratingCopy = [
  "Not useful",
  "Could be better",
  "Good",
  "Very good",
  "Excellent",
] as const;

export function VoiceSessionRatingDialog({
  open,
  sessionId,
  onClose,
}: {
  open: boolean;
  sessionId: string | null;
  onClose(): void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [rating, setRating] = useState<number | null>(null);
  const [hoveredRating, setHoveredRating] = useState<number | null>(null);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [saving, startSaving] = useTransition();
  const visibleRating = hoveredRating ?? rating ?? 0;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && sessionId && !dialog.open) {
      setRating(null);
      setHoveredRating(null);
      setFeedback("");
      setError(null);
      setSubmitted(false);
      dialog.showModal();
    } else if ((!open || !sessionId) && dialog.open) {
      dialog.close();
    }
  }, [open, sessionId]);

  function submit() {
    if (!sessionId || !rating || saving) return;

    startSaving(async () => {
      setError(null);
      try {
        await voiceRepository.submitSessionFeedback({
          sessionId,
          rating,
          feedback: feedback.trim() || null,
        });
        setSubmitted(true);
      } catch {
        setError("Your feedback could not be saved. Please try again.");
      }
    });
  }

  return (
    <dialog
      ref={dialogRef}
      className="surface fixed inset-x-0 bottom-0 top-auto m-0 max-h-[calc(100dvh-1rem)] w-full max-w-none overflow-y-auto rounded-b-none border-b-0 bg-[var(--panel)] p-0 text-[var(--ink)] backdrop:bg-[#02060c]/80 backdrop:backdrop-blur-md sm:inset-0 sm:m-auto sm:max-w-xl sm:rounded-[1.5rem] sm:border-b"
      aria-labelledby="voice-rating-title"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      {submitted ? (
        <div className="p-7 text-center sm:p-9">
          <span className="mx-auto grid size-16 place-items-center rounded-2xl border border-[#355a50] bg-[#17352f] text-[var(--teal)] shadow-[0_18px_50px_rgba(0,0,0,.22)]">
            <Check
              size={29}
              strokeWidth={2.4}
            />
          </span>
          <p className="eyebrow mt-5">Feedback received</p>
          <h2
            id="voice-rating-title"
            className="mt-1 text-2xl font-black tracking-[-.03em] sm:text-3xl"
          >
            Thanks for helping us improve
          </h2>
          <p className="mx-auto mt-3 max-w-sm leading-7 text-[var(--muted)]">
            Your rating has been saved and will help make future voice sessions better.
          </p>
          <button
            type="button"
            className="btn-primary mt-7 min-w-36"
            onClick={onClose}
          >
            Done
            <Check size={17} />
          </button>
        </div>
      ) : (
        <div className="relative p-6 sm:p-8">
          <button
            type="button"
            className="icon-button absolute right-4 top-4"
            onClick={onClose}
            aria-label="Skip session feedback"
            disabled={saving}
          >
            <X size={19} />
          </button>

          <div className="flex items-start gap-4 pr-10">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--blue-soft)] text-[var(--blue)]">
              <Sparkles size={22} />
            </span>
            <div>
              <p className="eyebrow">One last thing</p>
              <h2
                id="voice-rating-title"
                className="mt-1 text-2xl font-black tracking-[-.03em] sm:text-3xl"
              >
                How was your voice session?
              </h2>
              <p className="mt-2 leading-7 text-[var(--muted)]">
                A quick rating helps us shape a better learning experience.
              </p>
            </div>
          </div>

          <fieldset className="mt-7">
            <legend className="sr-only">Rate this voice session</legend>
            <div
              className="rounded-2xl border border-[var(--line)] bg-[var(--panel-2)] p-5 text-center sm:p-6"
              onMouseLeave={() => setHoveredRating(null)}
            >
              <div className="flex justify-center gap-1.5 sm:gap-2.5">
                {ratingCopy.map((label, index) => {
                  const value = index + 1;
                  const selected = value <= visibleRating;
                  return (
                    <button
                      key={label}
                      type="button"
                      className={`grid size-11 place-items-center rounded-xl transition duration-200 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-[var(--blue)] sm:size-12 ${
                        selected
                          ? "scale-105 bg-[#3a2e16] text-amber-400"
                          : "text-[#626878] hover:-translate-y-0.5 hover:bg-[var(--panel)] hover:text-amber-300"
                      }`}
                      onClick={() => setRating(value)}
                      onMouseEnter={() => setHoveredRating(value)}
                      aria-label={`${value} out of 5 — ${label}`}
                      aria-pressed={rating === value}
                    >
                      <Star
                        size={27}
                        fill={selected ? "currentColor" : "none"}
                        strokeWidth={1.8}
                      />
                    </button>
                  );
                })}
              </div>
              <p
                className={`mt-3 min-h-6 text-sm font-extrabold transition ${
                  visibleRating ? "text-[var(--ink)]" : "text-[var(--muted)]"
                }`}
                aria-live="polite"
              >
                {visibleRating
                  ? ratingCopy[visibleRating - 1]
                  : "Choose from 1 to 5 stars"}
              </p>
            </div>
          </fieldset>

          <label
            className="mt-5 block"
            htmlFor="voice-session-feedback"
          >
            <span className="flex items-center justify-between gap-3 text-sm font-black">
              <span className="flex items-center gap-2">
                <MessageSquareText
                  size={16}
                  className="text-[var(--blue)]"
                />
                Tell us more
              </span>
              <span className="text-xs font-semibold text-[var(--muted)]">
                Optional
              </span>
            </span>
            <textarea
              id="voice-session-feedback"
              className="mt-2 min-h-28 w-full resize-y rounded-2xl border border-[var(--line)] bg-[var(--panel-2)] px-4 py-3 text-sm leading-6 text-[var(--ink)] outline-none transition placeholder:text-[var(--muted)] focus:border-[var(--blue)] focus:ring-3 focus:ring-[var(--blue-soft)]"
              value={feedback}
              onChange={(event) => setFeedback(event.target.value)}
              maxLength={1000}
              placeholder="What worked well, or what could feel better?"
              disabled={saving}
            />
            <span className="mt-1.5 block text-right text-xs font-semibold tabular-nums text-[var(--muted)]">
              {feedback.length}/1000
            </span>
          </label>

          {error && (
            <p
              role="alert"
              className="mt-4 rounded-xl border border-[#70464d] bg-[var(--danger-soft)] px-4 py-3 text-sm font-semibold text-[#f2b1ab]"
            >
              {error}
            </p>
          )}

          <div className="mt-6 flex flex-col-reverse gap-3 border-t border-[var(--line)] pt-5 sm:flex-row sm:justify-end">
            <button
              type="button"
              className="btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Maybe later
            </button>
            <button
              type="button"
              className="btn-primary min-w-40"
              onClick={submit}
              disabled={!rating || saving}
            >
              {saving ? (
                <>
                  <LoaderCircle
                    className="animate-spin"
                    size={17}
                  />
                  Sending…
                </>
              ) : (
                <>
                  Send feedback
                  <Send size={16} />
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </dialog>
  );
}
