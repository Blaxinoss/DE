import "server-only";

import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../database.types";

export function createAdminSupabaseClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const isTestProject =
    Boolean(supabaseUrl) &&
    supabaseUrl?.replace(/\/+$/, "") ===
      process.env.TEST_PUBLIC_SUPABASE_URL?.replace(/\/+$/, "");
  const secretKey = isTestProject
    ? process.env.TEST_SUPABASE_SECRET_KEY
    : (process.env.SUPABASE_SECRET_KEY ?? process.env.SUPABASE_SERVICE_ROLE_KEY);

  if (!supabaseUrl || !secretKey) {
    throw new Error(
      isTestProject
        ? "TEST_SUPABASE_SECRET_KEY is missing"
        : "SUPABASE_SECRET_KEY is missing",
    );
  }

  return createSupabaseClient<Database>(supabaseUrl, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
