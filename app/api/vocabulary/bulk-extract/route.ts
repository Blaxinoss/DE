import { NextResponse } from "next/server";
import { z } from "zod";
import { consumeAiQuota } from "@/lib/ai/quota";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { extractBulkVocabularyFile } from "@/features/vocabulary/bulk-import/bulk-file-extractor";
import { validateBulkImportFile } from "@/features/vocabulary/bulk-import/bulk-file-validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const languageSchema = z.enum(["de", "en"]);
const maxMultipartBytes = 4 * 1024 * 1024 + 64 * 1024;

function jsonError(error: string, status: number) {
  return NextResponse.json(
    { error },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function fileValidationError(error: unknown) {
  const code = error instanceof Error ? error.message : "";
  if (code === "EMPTY_FILE") return jsonError("The selected file is empty.", 400);
  if (code === "FILE_TOO_LARGE") {
    return jsonError("The file must be 4 MB or smaller.", 413);
  }
  if (code === "PDF_TOO_MANY_PAGES") {
    return jsonError("PDF files can contain at most 3 pages.", 400);
  }
  if (code === "PDF_PAGE_COUNT_UNKNOWN") {
    return jsonError("Could not verify the number of pages in this PDF.", 400);
  }
  if (code === "FILE_TYPE_MISMATCH") {
    return jsonError("The file content does not match its declared format.", 400);
  }
  return jsonError("Upload a JPEG, PNG, WebP, or PDF file.", 415);
}

export async function POST(request: Request) {
  const requestOrigin = request.headers.get("origin");
  if (requestOrigin && requestOrigin !== new URL(request.url).origin) {
    return jsonError("Cross-origin requests are not allowed.", 403);
  }

  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (Number.isFinite(contentLength) && contentLength > maxMultipartBytes) {
    return jsonError("The upload is too large.", 413);
  }
  if (!request.headers.get("content-type")?.includes("multipart/form-data")) {
    return jsonError("Expected a file upload.", 415);
  }

  const formData = await request.formData().catch(() => null);
  if (!formData) return jsonError("Could not read the upload.", 400);
  const language = languageSchema.safeParse(formData.get("language"));
  const files = formData.getAll("file");
  if (!language.success || files.length !== 1 || !(files[0] instanceof File)) {
    return jsonError("Choose one valid file and learning language.", 400);
  }

  const client = await createServerSupabaseClient();
  const {
    data: { user },
    error: authError,
  } = await client.auth.getUser();
  if (authError || !user) {
    return jsonError("Your session expired. Please sign in again.", 401);
  }

  let validatedFile;
  try {
    validatedFile = await validateBulkImportFile(files[0]);
  } catch (error) {
    return fileValidationError(error);
  }

  try {
    await consumeAiQuota(client, "generate_word");
    const extracted = await extractBulkVocabularyFile(language.data, validatedFile);
    return NextResponse.json(extracted, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    if (error instanceof Error && error.message === "AI_DAILY_LIMIT_REACHED") {
      return jsonError("You have reached today's AI limit.", 429);
    }
    if (error instanceof Error && error.message === "GEMINI_API_KEY is missing") {
      return jsonError("AI file extraction is not configured.", 503);
    }
    console.error("Bulk vocabulary extraction failed.", error);
    return jsonError("Could not analyze this file. Please try again.", 502);
  }
}
