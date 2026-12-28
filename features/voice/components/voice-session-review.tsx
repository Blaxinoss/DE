import { CheckCircle2, LoaderCircle, Sparkles, Target } from "lucide-react";
import type { VoiceSessionReview as Review } from "../types";

const categoryLabels: Record<Review["corrections"][number]["category"], string> = {
  grammar: "Grammar",
  meaning: "Meaning",
  word_choice: "Word choice",
  word_order: "Word order",
  collocation: "Collocation",
  naturalness: "Naturalness",
};

export function VoiceSessionReview({
  review,
  loading,
  error,
}: {
  review: Review | null;
  loading: boolean;
  error: string | null;
}) {
  if (!review && !loading && !error) return null;

  if (loading) {
    return (
      <section className="surface flex items-center gap-3 p-5 xl:col-span-2 sm:p-6">
        <LoaderCircle
          className="animate-spin text-[var(--amber)]"
          size={22}
        />
        <div>
          <p className="font-black">Preparing your conversation review</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            We're identifying useful strengths and corrections from your conversation.
          </p>
        </div>
      </section>
    );
  }

  if (error) {
    return (
      <section className="surface border-[#70464d] p-5 xl:col-span-2 sm:p-6">
        <p className="font-black text-[var(--danger)]">Could not prepare the review</p>
        <p className="mt-1 text-sm text-[var(--muted)]">{error}</p>
      </section>
    );
  }

  if (!review) return null;

  return (
    <section className="surface p-5 xl:col-span-2 sm:p-7">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Conversation review</p>
          <h2 className="mt-1 text-2xl font-black">What to take away</h2>
        </div>
        <Sparkles
          className="text-[var(--amber)]"
          size={24}
        />
      </div>

      <p
        className="mt-5 leading-8 text-[var(--ink-soft)]"
        dir="rtl"
        lang="ar"
      >
        {review.summaryAr}
      </p>

      {review.strengths.length > 0 && (
        <div className="mt-6">
          <h3 className="flex items-center gap-2 font-black">
            <CheckCircle2
              className="text-[var(--teal)]"
              size={19}
            />
            Strengths
          </h3>
          <ul className="mt-3 grid gap-2">
            {review.strengths.map((strength) => (
              <li
                key={strength}
                className="surface-muted px-4 py-3 text-sm leading-7"
                dir="rtl"
                lang="ar"
              >
                {strength}
              </li>
            ))}
          </ul>
        </div>
      )}

      {review.corrections.length > 0 && (
        <div className="mt-6">
          <h3 className="font-black">Useful corrections</h3>
          <div className="mt-3 grid gap-3 lg:grid-cols-2">
            {review.corrections.map((correction, index) => (
              <article
                key={`${correction.original}-${index}`}
                className="surface-muted p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-black uppercase tracking-[.1em] text-[var(--blue)]">
                    {categoryLabels[correction.category]}
                  </span>
                  {correction.severity === "important" && (
                    <span className="rounded-full bg-[var(--danger-soft)] px-2 py-1 text-[10px] font-black uppercase tracking-[.1em] text-[var(--danger)]">
                      Important
                    </span>
                  )}
                </div>
                <p className="mt-3 text-sm text-[var(--muted)] line-through">
                  {correction.original}
                </p>
                <p className="mt-1 font-bold text-[var(--teal)]">
                  {correction.corrected}
                </p>
                <p
                  className="mt-3 text-sm leading-7 text-[var(--ink-soft)]"
                  dir="rtl"
                  lang="ar"
                >
                  {correction.explanationAr}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        {review.reviewPoints.length > 0 && (
          <div className="surface-muted p-4">
            <h3 className="flex items-center gap-2 font-black">
              <Target
                className="text-[var(--lime)]"
                size={19}
              />
              Points to review
            </h3>
            <ul
              className="mt-3 list-inside list-disc space-y-2 text-sm leading-7"
              dir="rtl"
              lang="ar"
            >
              {review.reviewPoints.map((point) => (
                <li key={point}>{point}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="surface-muted p-4">
          <h3 className="font-black">Next conversation</h3>
          <p
            className="mt-3 text-sm leading-7 text-[var(--ink-soft)]"
            dir="rtl"
            lang="ar"
          >
            {review.nextPracticeAr}
          </p>
        </div>
      </div>
    </section>
  );
}
