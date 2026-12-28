"use client";

import { memo, useCallback, useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  ClipboardPaste,
  FileText,
  LoaderCircle,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  LearningLanguage,
  Target,
  VocabularyDraft,
} from "@/features/learning/types";
import { languageDetails } from "@/features/learning/language-config";
import { WordIdentity } from "@/features/vocabulary/components/word-identity";
import type { WordSuggestion } from "@/features/vocabulary/dictionary-schema";
import { searchBulkDictionaryCandidates } from "../bulk-import-actions";
import { generateAndSaveDictionaryBatch } from "../bulk-generation-actions";
import {
  BULK_GENERATION_BATCH_SIZE,
  MAX_BULK_IMPORT_FILE_BYTES,
} from "../bulk-import-config";
import { parsePastedVocabulary } from "../bulk-paste-parser";
import type {
  BulkCandidateMatch,
  BulkExtractionResponse,
  BulkImportEntry,
} from "../bulk-import-schema";

type Step = "source" | "review" | "resolve";
type SourceMode = "paste" | "file";
type EditableEntry = BulkImportEntry & { selected: boolean };
const EXACT_CANDIDATE_SCORE = 0.98;
const VISIBLE_MATCHES_INCREMENT = 20;

function chunks<T>(items: T[], size: number): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, (index + 1) * size),
  );
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : "Please try again.";
}

function StepPill({
  active,
  done,
  children,
}: {
  active: boolean;
  done: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`rounded-full border px-3 py-1.5 text-xs font-extrabold transition ${
        active
          ? "border-[var(--blue-strong)] bg-[var(--blue-soft)] text-[var(--blue)]"
          : done
            ? "border-[var(--lime-line)] bg-[var(--lime-soft)] text-[var(--lime)]"
            : "border-[var(--line)] text-[var(--muted)]"
      }`}
    >
      {children}
    </span>
  );
}

const ReviewEntryRow = memo(function ReviewEntryRow({
  entry,
  index,
  language,
  onChange,
  onRemove,
}: {
  entry: EditableEntry;
  index: number;
  language: LearningLanguage;
  onChange(inputId: string, changes: Partial<EditableEntry>): void;
  onRemove(inputId: string): void;
}) {
  return (
    <div
      className={`grid gap-3 rounded-2xl border p-3 sm:grid-cols-[36px_1fr_1fr_42px] ${entry.needsReview ? "border-[#6a5731] bg-[#2d271a]/45" : "border-[var(--line)] bg-[var(--panel-muted)]"}`}
    >
      <button
        type="button"
        onClick={() => onChange(entry.inputId, { selected: !entry.selected })}
        className={`mt-1 grid size-7 place-items-center rounded-lg border ${entry.selected ? "border-[var(--lime)] bg-[var(--lime)] text-[#14200e]" : "border-[var(--line)] text-transparent"}`}
        aria-label={`${entry.selected ? "Deselect" : "Select"} entry ${index + 1}`}
      >
        <Check size={16} />
      </button>
      <label>
        <span className="label">{languageDetails[language].name}</span>
        <input
          className="field"
          value={entry.text}
          lang={language}
          onChange={(event) => onChange(entry.inputId, { text: event.target.value })}
        />
      </label>
      <label>
        <span className="label">
          Arabic hint <span className="font-normal text-[var(--muted)]">optional</span>
        </span>
        <input
          className="field"
          dir="rtl"
          lang="ar"
          value={entry.translationHint ?? ""}
          onChange={(event) =>
            onChange(entry.inputId, { translationHint: event.target.value || null })
          }
        />
      </label>
      <button
        type="button"
        className="icon-button mt-6 text-[var(--danger)]"
        onClick={() => onRemove(entry.inputId)}
        aria-label="Remove entry"
      >
        <Trash2 size={17} />
      </button>
      {(entry.grammarHint || entry.needsReview) && (
        <div className="sm:col-start-2 sm:col-span-2 flex flex-wrap gap-2 text-xs">
          {entry.grammarHint && (
            <span className="chip">Grammar: {entry.grammarHint}</span>
          )}
          {entry.needsReview && (
            <span className="rounded-full bg-[#5a4d32] px-2.5 py-1 font-bold text-[var(--amber)]">
              Needs review
            </span>
          )}
        </div>
      )}
    </div>
  );
});

const SenseOption = memo(function SenseOption({
  suggestion,
  language,
  selected,
  alreadyAdded,
  onToggle,
}: {
  suggestion: WordSuggestion;
  language: LearningLanguage;
  selected: boolean;
  alreadyAdded: boolean;
  onToggle(id: string): void;
}) {
  return (
    <button
      type="button"
      disabled={alreadyAdded || suggestion.id === null}
      onClick={() => {
        if (suggestion.id) onToggle(suggestion.id);
      }}
      className={`w-full rounded-xl border p-3 text-left transition ${
        alreadyAdded
          ? "border-[var(--line)] bg-[var(--panel-muted)] opacity-55"
          : selected
            ? "border-[var(--lime)] bg-[var(--lime-soft)]"
            : "border-[var(--line)] bg-[var(--panel-soft)] hover:border-[var(--blue-strong)]"
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 grid size-6 shrink-0 place-items-center rounded-full border ${
            selected
              ? "border-[var(--lime)] bg-[var(--lime)] text-[#13200d]"
              : "border-[var(--line)] text-transparent"
          }`}
        >
          <Check size={14} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-2">
            <WordIdentity
              word={suggestion.word}
              type={suggestion.type}
              grammar={suggestion.grammar}
              language={language}
            />
            {alreadyAdded && <span className="chip">Already added</span>}
          </span>
          <span
            className="mt-1 block font-bold text-[var(--ink-soft)]"
            dir="rtl"
            lang="ar"
          >
            {suggestion.meaningAr}
          </span>
          {suggestion.example && (
            <span
              className="mt-2 block text-sm leading-6 text-[var(--muted)]"
              lang={language}
            >
              {suggestion.example}
            </span>
          )}
        </span>
      </div>
    </button>
  );
});

export function BulkImportDialog({
  language,
  existingLexiconIds,
  onSave,
  onClose,
}: {
  language: LearningLanguage;
  existingLexiconIds: ReadonlySet<string>;
  onSave(drafts: VocabularyDraft[]): Promise<unknown>;
  onClose(): void;
}) {
  const [step, setStep] = useState<Step>("source");
  const [sourceMode, setSourceMode] = useState<SourceMode>("paste");
  const [pastedText, setPastedText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [entries, setEntries] = useState<EditableEntry[]>([]);
  const [matches, setMatches] = useState<BulkCandidateMatch[]>([]);
  const [selectedSenseIds, setSelectedSenseIds] = useState<Set<string>>(new Set());
  const [generationIds, setGenerationIds] = useState<Set<string>>(new Set());
  const [generatedIds, setGeneratedIds] = useState<Set<string>>(new Set());
  const [hasMoreEntries, setHasMoreEntries] = useState(false);
  const [target, setTarget] = useState<Target>("active");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [message, setMessage] = useState("");
  const [visibleMatchCount, setVisibleMatchCount] = useState(VISIBLE_MATCHES_INCREMENT);

  const selectedEntries = useMemo(
    () => entries.filter((entry) => entry.selected),
    [entries],
  );
  const selectedEntriesById = useMemo(
    () => new Map(selectedEntries.map((entry) => [entry.inputId, entry])),
    [selectedEntries],
  );
  const visibleMatches = matches.slice(0, visibleMatchCount);
  const allSuggestions = useMemo(
    () =>
      matches.flatMap((match) => [...match.suggestions, ...match.generatedSuggestions]),
    [matches],
  );
  const selectedSuggestions = useMemo(
    () =>
      allSuggestions.filter(
        (suggestion): suggestion is WordSuggestion & { id: string } =>
          suggestion.id !== null &&
          selectedSenseIds.has(suggestion.id) &&
          !existingLexiconIds.has(suggestion.id),
      ),
    [allSuggestions, selectedSenseIds, existingLexiconIds],
  );

  const updateEntry = useCallback(
    (inputId: string, changes: Partial<EditableEntry>) => {
      setEntries((current) =>
        current.map((item) =>
          item.inputId === inputId ? { ...item, ...changes } : item,
        ),
      );
    },
    [],
  );

  const removeEntry = useCallback((inputId: string) => {
    setEntries((current) => current.filter((item) => item.inputId !== inputId));
  }, []);

  const toggleSense = useCallback((id: string) => {
    setSelectedSenseIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  function loadEntries(next: BulkImportEntry[], more = false) {
    setEntries(next.map((entry) => ({ ...entry, selected: true })));
    setHasMoreEntries(more);
    setMessage("");
    setStep("review");
  }

  function analyzePaste() {
    try {
      const parsed = parsePastedVocabulary(pastedText, language);
      if (parsed.length === 0) {
        setMessage("Paste at least one word or expression.");
        return;
      }
      loadEntries(parsed);
    } catch (error) {
      const code = errorText(error);
      setMessage(
        code === "BULK_IMPORT_LIMIT_EXCEEDED"
          ? "This list exceeds the 200-entry safety limit. Split it into smaller imports."
          : "Check the pasted list. Each line should contain one word or expression.",
      );
    }
  }

  async function analyzeFile() {
    if (!file) {
      setMessage("Choose a JPEG, PNG, WebP, or PDF file first.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const formData = new FormData();
      formData.set("language", language);
      formData.set("file", file);
      const response = await fetch("/api/vocabulary/bulk-extract", {
        method: "POST",
        body: formData,
      });
      const payload = (await response.json().catch(() => null)) as
        BulkExtractionResponse | { error?: string } | null;
      if (!response.ok) {
        throw new Error(
          payload && "error" in payload
            ? payload.error
            : "Could not analyze this file.",
        );
      }
      const extracted = payload as BulkExtractionResponse;
      if (extracted.entries.length === 0) {
        const reason =
          extracted.documentType === "continuous_text"
            ? "This looks like continuous text. Upload an explicit vocabulary list instead."
            : extracted.documentType === "unreadable"
              ? "The document could not be read clearly. Try a sharper image."
              : "No explicit vocabulary list was found in this document.";
        setMessage(reason);
        return;
      }
      loadEntries(
        extracted.entries.map((entry) => ({ ...entry, inputId: crypto.randomUUID() })),
        extracted.hasMoreEntries,
      );
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function findMatches() {
    if (selectedEntries.length === 0) {
      setMessage("Select at least one entry to continue.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      const result = await searchBulkDictionaryCandidates({
        language,
        entries: selectedEntries.map(({ inputId, text }) => ({ inputId, text })),
      });
      if (!result.ok) throw new Error(result.error);
      setMatches(result.matches);
      setGenerationIds(
        new Set(
          result.matches
            .filter((match) => match.suggestions.length === 0)
            .map((match) => match.inputId),
        ),
      );
      setSelectedSenseIds(new Set());
      setGeneratedIds(new Set());
      setVisibleMatchCount(VISIBLE_MATCHES_INCREMENT);
      setStep("resolve");
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  async function generateSelected() {
    const sources = selectedEntries.filter((entry) => generationIds.has(entry.inputId));
    if (sources.length === 0) return;
    const batches = chunks(sources, BULK_GENERATION_BATCH_SIZE);
    setBusy(true);
    setMessage("");
    setProgress(0);

    try {
      let failedCount = 0;
      for (let index = 0; index < batches.length; index += 1) {
        const batch = batches[index]!;
        const result = await generateAndSaveDictionaryBatch({
          language,
          entries: batch.map(({ inputId, text, translationHint, grammarHint }) => ({
            inputId,
            text,
            translationHint,
            grammarHint,
          })),
        });
        if (!result.ok) throw new Error(result.error);
        failedCount += result.failedInputIds.length;

        const generatedByInput = new Map(
          result.results.map((item) => [item.inputId, item]),
        );
        setMatches((current) =>
          current.map((match) => {
            const generated = generatedByInput.get(match.inputId);
            if (!generated) return match;
            return {
              ...match,
              generatedSuggestions: [
                ...match.generatedSuggestions,
                ...generated.suggestions,
              ],
            };
          }),
        );
        const completed = new Set(result.results.map((item) => item.inputId));
        setGenerationIds(
          (current) => new Set([...current].filter((id) => !completed.has(id))),
        );
        setGeneratedIds((current) => new Set([...current, ...completed]));
        setProgress(index + 1);
      }
      if (failedCount > 0) {
        setMessage(
          `${failedCount} ${failedCount === 1 ? "entry" : "entries"} could not be generated or saved. Successful entries were kept; retry the remaining ones.`,
        );
      }
    } catch (error) {
      setMessage(
        `${errorText(error)} Completed batches were kept; retry the remaining items.`,
      );
    } finally {
      setBusy(false);
    }
  }

  async function addSelected() {
    if (selectedSuggestions.length === 0) {
      setMessage("Choose at least one meaning before adding vocabulary.");
      return;
    }
    const unique = [
      ...new Map(selectedSuggestions.map((item) => [item.id, item])).values(),
    ];
    setBusy(true);
    setMessage("");
    try {
      await onSave(
        unique.map((suggestion) => ({
          lexiconId: suggestion.id,
          word: suggestion.word,
          meaningAr: suggestion.meaningAr,
          type: suggestion.type,
          target,
          state: "new",
          grammar: suggestion.grammar,
          commonness: suggestion.commonness,
          chunk: suggestion.chunk,
          example: suggestion.example,
        })),
      );
      toast.success(
        unique.length === 1
          ? "1 vocabulary entry imported"
          : `${unique.length} vocabulary entries imported`,
      );
      onClose();
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end bg-[#02060c]/90 sm:items-center sm:justify-center sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Import vocabulary"
    >
      <div className="flex max-h-[96vh] w-full flex-col overflow-hidden rounded-t-[1.7rem] border border-[var(--line)] bg-[var(--panel)] shadow-2xl sm:max-w-5xl sm:rounded-[1.7rem]">
        <header className="border-b border-[var(--line)] px-5 py-4 sm:px-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow">Bulk vocabulary</p>
              <h2 className="mt-1 text-2xl font-black text-[var(--ink)]">
                Import your word list
              </h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Reuse the shared dictionary, then generate only what is missing.
              </p>
            </div>
            <button
              type="button"
              className="icon-button"
              onClick={onClose}
              aria-label="Close"
            >
              <X size={20} />
            </button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <StepPill
              active={step === "source"}
              done={step !== "source"}
            >
              1. Source
            </StepPill>
            <StepPill
              active={step === "review"}
              done={step === "resolve"}
            >
              2. Review
            </StepPill>
            <StepPill
              active={step === "resolve"}
              done={false}
            >
              3. Choose senses
            </StepPill>
          </div>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 sm:p-7">
          {step === "source" && (
            <div className="mx-auto max-w-3xl space-y-5">
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--panel-muted)] p-1.5">
                {(["paste", "file"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setSourceMode(mode);
                      setMessage("");
                    }}
                    className={`flex min-h-11 items-center justify-center gap-2 rounded-xl text-sm font-extrabold transition ${sourceMode === mode ? "bg-[var(--panel-soft)] text-[var(--ink)] shadow" : "text-[var(--muted)]"}`}
                  >
                    {mode === "paste" ? (
                      <ClipboardPaste size={18} />
                    ) : (
                      <Upload size={18} />
                    )}
                    {mode === "paste" ? "Paste a list" : "Upload a file"}
                  </button>
                ))}
              </div>

              {sourceMode === "paste" ? (
                <div>
                  <label
                    className="label"
                    htmlFor="bulk-paste"
                  >
                    One word or expression per line
                  </label>
                  <textarea
                    id="bulk-paste"
                    className="field min-h-64 resize-y leading-7"
                    value={pastedText}
                    onChange={(event) => setPastedText(event.target.value)}
                    placeholder={`sich erinnern = يتذكر\nabhängig von = يعتمد على\nzuverlässig = ....`}
                    lang={language}
                    autoFocus
                  />
                  <p className="mt-2 text-sm text-[var(--muted)]">
                    Translations after “=” or a tab are kept as hints. Ordinary hyphens
                    stay untouched.
                  </p>
                </div>
              ) : (
                <label
                  className={`group grid min-h-64 w-full place-items-center rounded-2xl border border-dashed
                 border-[var(--blue-line)] ${file ? "bg-cyan-900" : "bg-[var(--blue-soft)]"} p-8 text-center transition hover:border-[var(--blue)]`}
                >
                  <input
                    type="file"
                    className="hidden"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(event) => {
                      setFile(event.target.files?.[0] ?? null);
                      setMessage("");
                    }}
                  />
                  <span>
                    <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-(--panel) text-[var(--blue)]">
                      <FileText size={26} />
                    </span>
                    <span className="mt-4 block font-black text-[var(--ink)]">
                      {file ? file.name : "Choose an image or PDF"}
                    </span>
                    <span className="mt-1 block text-sm text-[var(--muted)]">
                      JPEG, PNG, WebP or PDF · up to{" "}
                      {MAX_BULK_IMPORT_FILE_BYTES / 1024 / 1024} MB · PDF up to 3 pages
                    </span>
                  </span>
                </label>
              )}
            </div>
          )}

          {step === "review" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-black">Review extracted entries</h3>
                  <p className="text-sm text-[var(--muted)]">
                    Correct mistakes and remove anything you do not want to search.
                  </p>
                </div>
                <span className="chip">
                  {selectedEntries.length} of {entries.length} selected
                </span>
              </div>
              {hasMoreEntries && (
                <div className="flex gap-2 rounded-xl border border-[#6a5731] bg-[#2d271a] p-3 text-sm text-[var(--amber)]">
                  <AlertTriangle
                    className="shrink-0"
                    size={18}
                  />
                  The document may contain more entries than could be extracted. Import
                  these first, then upload the remaining pages.
                </div>
              )}
              <div className="space-y-2">
                {entries.map((entry, index) => (
                  <ReviewEntryRow
                    key={entry.inputId}
                    entry={entry}
                    index={index}
                    language={language}
                    onChange={updateEntry}
                    onRemove={removeEntry}
                  />
                ))}
              </div>
            </div>
          )}

          {step === "resolve" && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[var(--blue-line)] bg-[var(--blue-soft)] p-4">
                <p className="font-black text-[var(--ink)]">
                  Choose the meaning that fits
                </p>
                <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
                  Exact and fuzzy results are suggestions only. Fuzzy matches are never
                  selected automatically. Mark “Generate” only when none of the existing
                  senses fits.
                </p>
              </div>
              {visibleMatches.map((match) => {
                const source = selectedEntriesById.get(match.inputId);
                const wantsGeneration = generationIds.has(match.inputId);
                const wasGenerated = generatedIds.has(match.inputId);
                const hasExact = match.suggestions.some(
                  (suggestion) => (suggestion.score ?? 0) >= EXACT_CANDIDATE_SCORE,
                );
                const hasSimilar = match.suggestions.some(
                  (suggestion) => (suggestion.score ?? 0) < EXACT_CANDIDATE_SCORE,
                );
                return (
                  <article
                    key={match.inputId}
                    className="surface-muted overflow-hidden"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--line)] p-4">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3
                            className="text-lg font-black"
                            lang={language}
                          >
                            {match.query}
                          </h3>
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-extrabold ${hasExact ? "bg-[var(--lime-soft)] text-[var(--lime)]" : hasSimilar ? "bg-[#2d271a] text-[var(--amber)]" : "bg-[var(--panel-soft)] text-[var(--muted)]"}`}
                          >
                            {hasExact
                              ? hasSimilar
                                ? "Exact + similar"
                                : "Exact"
                              : hasSimilar
                                ? "Similar · check spelling"
                                : wasGenerated
                                  ? "Generated"
                                  : "No match"}
                          </span>
                        </div>
                        {source?.translationHint && (
                          <p
                            className="mt-1 text-sm font-bold text-[var(--ink-soft)]"
                            dir="rtl"
                            lang="ar"
                          >
                            {source.translationHint}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={busy || wasGenerated}
                        onClick={() =>
                          setGenerationIds((current) => {
                            const next = new Set(current);
                            if (next.has(match.inputId)) next.delete(match.inputId);
                            else next.add(match.inputId);
                            return next;
                          })
                        }
                        className={`inline-flex min-h-10 items-center gap-2 rounded-xl border px-3 text-sm font-extrabold transition ${wantsGeneration ? "border-[var(--blue-strong)] bg-[var(--blue-soft)] text-[var(--blue)]" : "border-[var(--line)] bg-[var(--panel-soft)] text-[var(--muted)]"}`}
                      >
                        <Sparkles size={16} />
                        {wasGenerated
                          ? "Generated"
                          : wantsGeneration
                            ? "Will generate"
                            : "Generate another sense"}
                      </button>
                    </div>
                    <div className="space-y-4 p-4">
                      {match.suggestions.length === 0 &&
                        match.generatedSuggestions.length === 0 && (
                          <p className="rounded-xl border border-dashed border-[var(--line)] p-4 text-sm text-[var(--muted)]">
                            No shared dictionary candidate. Keep “Will generate”
                            selected to create it with AI.
                          </p>
                        )}
                      <div className="grid gap-3 lg:grid-cols-2">
                        {[
                          ...match.suggestions.map((sense) => ({
                            sense,
                            generated: false,
                          })),
                          ...match.generatedSuggestions.map((sense) => ({
                            sense,
                            generated: true,
                          })),
                        ].map(({ sense, generated }) => {
                          const id = sense.id;
                          return (
                            <div
                              key={`${generated ? "generated" : "dictionary"}:${id ?? sense.senseKey}`}
                              className="space-y-2"
                            >
                              <span
                                className={`block text-xs font-extrabold uppercase tracking-wider ${generated ? "text-[var(--blue)]" : (sense.score ?? 0) >= EXACT_CANDIDATE_SCORE ? "text-[var(--lime)]" : "text-[var(--amber)]"}`}
                              >
                                {generated
                                  ? "AI generated"
                                  : (sense.score ?? 0) >= EXACT_CANDIDATE_SCORE
                                    ? "Exact match"
                                    : `${Math.round((sense.score ?? 0) * 100)}% text match`}
                              </span>
                              <SenseOption
                                suggestion={sense}
                                language={language}
                                selected={id ? selectedSenseIds.has(id) : false}
                                alreadyAdded={id ? existingLexiconIds.has(id) : false}
                                onToggle={toggleSense}
                              />
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </article>
                );
              })}
              {visibleMatchCount < matches.length && (
                <button
                  type="button"
                  className="btn-secondary mx-auto flex"
                  onClick={() =>
                    setVisibleMatchCount((count) => count + VISIBLE_MATCHES_INCREMENT)
                  }
                >
                  Show next{" "}
                  {Math.min(
                    VISIBLE_MATCHES_INCREMENT,
                    matches.length - visibleMatchCount,
                  )}{" "}
                  of {matches.length}
                </button>
              )}
            </div>
          )}

          {message && (
            <div className="mt-5 flex gap-2 rounded-xl border border-[#70464d] bg-[var(--danger-soft)] p-3 text-sm font-bold text-[var(--danger)]">
              <AlertTriangle
                className="shrink-0"
                size={18}
              />
              {message}
            </div>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] bg-[var(--panel-muted)] px-5 py-4 sm:px-7">
          <div>
            {step !== "source" && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={() => {
                  setMessage("");
                  setStep(step === "resolve" ? "review" : "source");
                }}
              >
                <ArrowLeft size={17} />
                Back
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-3">
            {step === "source" && (
              <button
                type="button"
                className="btn-primary"
                disabled={busy}
                onClick={sourceMode === "paste" ? analyzePaste : analyzeFile}
              >
                {busy ? (
                  <LoaderCircle
                    className="animate-spin"
                    size={18}
                  />
                ) : sourceMode === "paste" ? (
                  <Search size={18} />
                ) : (
                  <Sparkles size={18} />
                )}
                {busy
                  ? "Analyzing…"
                  : sourceMode === "paste"
                    ? "Review list"
                    : "Analyze file"}
              </button>
            )}
            {step === "review" && (
              <button
                type="button"
                className="btn-primary"
                disabled={busy || selectedEntries.length === 0}
                onClick={findMatches}
              >
                {busy ? (
                  <LoaderCircle
                    className="animate-spin"
                    size={18}
                  />
                ) : (
                  <Search size={18} />
                )}
                {busy ? "Searching…" : `Find matches for ${selectedEntries.length}`}
              </button>
            )}
            {step === "resolve" && generationIds.size > 0 && (
              <button
                type="button"
                className="btn-secondary"
                disabled={busy}
                onClick={generateSelected}
              >
                {busy ? (
                  <LoaderCircle
                    className="animate-spin"
                    size={18}
                  />
                ) : (
                  <Sparkles size={18} />
                )}
                {busy
                  ? `Generating batch ${progress + 1}…`
                  : `Generate ${generationIds.size} selected`}
              </button>
            )}
            {step === "resolve" && (
              <select
                className="field w-auto"
                value={target}
                onChange={(event) => setTarget(event.target.value as Target)}
                aria-label="Learning target"
              >
                <option value="active">Active target</option>
                <option value="passive">Passive target</option>
              </select>
            )}
            {step === "resolve" && (
              <button
                type="button"
                className="btn-primary"
                disabled={busy || selectedSuggestions.length === 0}
                onClick={addSelected}
              >
                <Check size={18} />
                Add {selectedSuggestions.length} selected
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
}
