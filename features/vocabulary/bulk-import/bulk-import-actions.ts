"use server";

import { ZodError } from "zod";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { searchSharedDictionaryBulkCandidates } from "@/features/vocabulary/shared-dictionary-repository";
import {
  bulkCandidateLookupSchema,
  type BulkCandidateMatch,
} from "./bulk-import-schema";

export type BulkCandidateLookupResult =
  { ok: true; matches: BulkCandidateMatch[] } | { ok: false; error: string };

export async function searchBulkDictionaryCandidates(
  rawInput: unknown,
): Promise<BulkCandidateLookupResult> {
  try {
    const input = bulkCandidateLookupSchema.parse(rawInput);
    const client = await createServerSupabaseClient();
    const {
      data: { user },
      error: authError,
    } = await client.auth.getUser();

    if (authError || !user) {
      return { ok: false, error: "Your session expired. Please sign in again." };
    }

    const matches = await searchSharedDictionaryBulkCandidates(
      client,
      input.language,
      input.entries,
    );
    return { ok: true, matches };
  } catch (error) {
    if (error instanceof ZodError) {
      return { ok: false, error: "Check the imported vocabulary and try again." };
    }

    console.error("Could not search bulk dictionary candidates.", error);
    return { ok: false, error: "Could not search the shared dictionary." };
  }
}
