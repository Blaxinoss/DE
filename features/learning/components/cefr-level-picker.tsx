"use client";

import { Check } from "lucide-react";
import { cefrLevels } from "@/features/learning/types";
import type { CEFRLevel } from "@/features/learning/types";

const levelDescriptions: Record<CEFRLevel, string> = {
  A1: "كلمات وعبارات يومية بسيطة",
  A2: "مواقف الحياة اليومية المعتادة",
  B1: "محادثة مستقلة في موضوعات مألوفة",
  B2: "تعبير طبيعي ومفصل",
  C1: "لغة متقدمة ودقيقة",
  C2: "تعبير مرن قريب من المتحدث الأصلي",
};

export function CefrLevelPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: CEFRLevel | null;
  onChange(level: CEFRLevel): void;
  disabled?: boolean;
}) {
  return (
    <fieldset disabled={disabled}>
      <legend className="text-sm font-black text-[var(--ink)]">
        اختر مستواك الحالي
      </legend>
      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {cefrLevels.map((level) => {
          const selected = value === level;
          return (
            <button
              key={level}
              type="button"
              className={`rounded-2xl border p-4 text-left transition ${
                selected
                  ? "border-[var(--lime)] bg-[var(--lime-soft)]"
                  : "border-[var(--line)] bg-[var(--panel-soft)] hover:border-[var(--blue-strong)]"
              }`}
              aria-pressed={selected}
              onClick={() => onChange(level)}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-lg font-black text-[var(--ink)]">{level}</span>
                {selected && (
                  <span className="grid size-5 place-items-center rounded-full bg-[var(--lime)] text-[#17200e]">
                    <Check
                      size={12}
                      strokeWidth={3}
                    />
                  </span>
                )}
              </span>
              <span
                className="mt-1 block text-right text-xs leading-5 text-[var(--muted)]"
                dir="rtl"
                lang="ar"
              >
                {levelDescriptions[level]}
              </span>
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}
