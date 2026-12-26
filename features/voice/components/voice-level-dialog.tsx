"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { BookOpenCheck, LoaderCircle, Sparkles, X } from "lucide-react";
import { CefrLevelPicker } from "@/features/learning/components/cefr-level-picker";
import { languageDetails } from "@/features/learning/language-config";
import type { SetUserLanguageLevelResult } from "@/features/learning/language-preference-actions";
import type { CEFRLevel, LearningLanguage } from "@/features/learning/types";

export function VoiceLevelDialog({
  open,
  language,
  onClose,
  onSave,
  onSaved,
}: {
  open: boolean;
  language: LearningLanguage;
  onClose(): void;
  onSave(level: CEFRLevel): Promise<SetUserLanguageLevelResult>;
  onSaved(): void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedLevel, setSelectedLevel] = useState<CEFRLevel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, startSaving] = useTransition();
  const details = languageDetails[language];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      setSelectedLevel(null);
      setError(null);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open, language]);

  function submit() {
    if (!selectedLevel || saving) return;

    startSaving(async () => {
      const result = await onSave(selectedLevel);
      if (!result.ok) {
        setError("تعذر حفظ المستوى. حاول مرة أخرى.");
        return;
      }

      onSaved();
    });
  }

  return (
    <dialog
      ref={dialogRef}
      className="surface fixed inset-x-0 bottom-0 top-auto m-0 max-h-[calc(100dvh-1rem)] w-full max-w-none overflow-y-auto rounded-b-none border-b-0 bg-[var(--panel)] p-0 text-[var(--ink)] backdrop:bg-[#02060c]/78 backdrop:backdrop-blur-sm sm:inset-0 sm:m-auto sm:max-w-2xl sm:rounded-[1.5rem] sm:border-b"
      aria-labelledby="voice-level-title"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onClose();
      }}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
    >
      <div className="relative p-6 sm:p-8">
        <button
          type="button"
          className="icon-button absolute right-4 top-4"
          onClick={onClose}
          aria-label="Close language level selection"
          disabled={saving}
        >
          <X size={19} />
        </button>

        <div className="flex items-start gap-4 pr-10">
          <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-[var(--lime-soft)] text-[var(--lime)]">
            <Sparkles size={22} />
          </span>
          <div>
            <p className="eyebrow">Personalized tutor</p>
            <h2
              id="voice-level-title"
              className="mt-1 text-2xl font-black tracking-[-.03em] text-[var(--ink)] sm:text-3xl"
            >
              ما مستواك في {details.arabicName}؟
            </h2>
            <p
              className="mt-2 leading-7 text-[var(--muted)]"
              dir="rtl"
              lang="ar"
            >
              سيستخدم المدرّب هذا المستوى ليضبط المفردات وسرعة الحديث وطريقة الشرح بما
              يناسبك.
            </p>
          </div>
        </div>

        <div className="mt-7 rounded-2xl border border-[var(--blue-line)] bg-[var(--blue-soft)] p-4">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-[var(--panel)] text-[var(--blue)]">
              <BookOpenCheck size={20} />
            </span>
            <div>
              <p className="text-xs font-black uppercase tracking-[.14em] text-[var(--muted)]">
                Current language
              </p>
              <p className="mt-0.5 font-black text-[var(--ink)]">
                {details.nativeName}
                <span className="ml-2 text-sm font-semibold text-[var(--muted)]">
                  {details.name}
                </span>
              </p>
            </div>
          </div>
        </div>

        <div className="mt-7">
          <CefrLevelPicker
            value={selectedLevel}
            onChange={setSelectedLevel}
            disabled={saving}
          />
        </div>

        {error && (
          <p
            role="alert"
            className="mt-5 rounded-xl border border-[#70464d] bg-[var(--danger-soft)] px-4 py-3 text-sm font-semibold text-[#f2b1ab]"
          >
            {error}
          </p>
        )}

        <div className="mt-8 flex justify-end gap-3 border-t border-[var(--line)] pt-5">
          <button
            type="button"
            className="btn-secondary"
            onClick={onClose}
            disabled={saving}
          >
            Not now
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={submit}
            disabled={!selectedLevel || saving}
          >
            {saving ? (
              <>
                <LoaderCircle
                  className="animate-spin"
                  size={17}
                />
                Saving…
              </>
            ) : (
              <>
                Save and start
                <Sparkles size={17} />
              </>
            )}
          </button>
        </div>
      </div>
    </dialog>
  );
}
