"use server";

import { cefrLevels, learningLanguages } from "@/features/learning/types";
import type { CEFRLevel, LearningLanguage } from "@/features/learning/types";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export type SetUserLanguageLevelResult =
  { ok: true; message: string } | { ok: false; message: string };

export type GetUserLanguageLevelResult =
  { ok: true; level: CEFRLevel | null } | { ok: false; message: string };

export async function getUserLanguageLevel(
  language: LearningLanguage,
): Promise<GetUserLanguageLevelResult> {
  if (!learningLanguages.includes(language)) {
    return { ok: false, message: "Invalid learning language." };
  }

  try {
    const client = await createServerSupabaseClient();
    const {
      data: { user },
      error: userError,
    } = await client.auth.getUser();

    if (userError || !user) {
      return { ok: false, message: "Authentication required." };
    }

    const { data, error } = await client
      .from("user_language_preferences")
      .select("cefr_level")
      .eq("user_id", user.id)
      .eq("language", language)
      .maybeSingle();

    if (error) {
      console.error("Could not read the user's language level.", error);
      return { ok: false, message: "Could not check your language level." };
    }

    return { ok: true, level: data?.cefr_level ?? null };
  } catch (error) {
    console.error("Could not read the user's language level.", error);
    return { ok: false, message: "Could not check your language level." };
  }
}

export async function setUserLanguageLevel(
  language: LearningLanguage,
  level: CEFRLevel,
): Promise<SetUserLanguageLevelResult> {
  if (!learningLanguages.includes(language) || !cefrLevels.includes(level)) {
    return { ok: false, message: "Invalid language or CEFR level." };
  }

  try {
    const client = await createServerSupabaseClient();
    const {
      data: { user },
      error: userError,
    } = await client.auth.getUser();

    if (userError || !user) {
      return { ok: false, message: "Authentication required." };
    }

    const { error } = await client.from("user_language_preferences").upsert(
      {
        user_id: user.id,
        language,
        cefr_level: level,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "user_id,language" },
    );

    if (error) {
      console.error("Could not save the user's language level.", error);
      return { ok: false, message: "Could not save your language level." };
    }

    return { ok: true, message: "Language level saved." };
  } catch (error) {
    console.error("Could not save the user's language level.", error);
    return { ok: false, message: "Could not save your language level." };
  }
}
