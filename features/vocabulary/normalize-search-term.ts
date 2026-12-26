import type { LearningLanguage } from "@/features/learning/types";

export function normalizeSearchTerm(value: string, language: LearningLanguage): string {
  const locale = language === "de" ? "de-DE" : "en-US";

  return value.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase(locale);
}
