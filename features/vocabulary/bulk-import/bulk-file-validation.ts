import {
  BULK_IMPORT_MIME_TYPES,
  MAX_BULK_IMPORT_FILE_BYTES,
  MAX_BULK_IMPORT_PDF_PAGES,
} from "./bulk-import-config";

export type ValidatedBulkFile = {
  bytes: Uint8Array;
  mimeType: (typeof BULK_IMPORT_MIME_TYPES)[number];
};

function startsWith(bytes: Uint8Array, signature: number[]): boolean {
  return signature.every((value, index) => bytes[index] === value);
}

export function detectBulkFileType(
  bytes: Uint8Array,
): ValidatedBulkFile["mimeType"] | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    return "image/png";
  }
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  ) {
    return "image/webp";
  }
  if (String.fromCharCode(...bytes.slice(0, 5)) === "%PDF-") {
    return "application/pdf";
  }
  return null;
}

export function countPdfPages(bytes: Uint8Array): number | null {
  const text = new TextDecoder("latin1").decode(bytes);
  const pageObjects = text.match(/\/Type\s*\/Page(?!s)\b/g)?.length ?? 0;
  if (pageObjects > 0) return pageObjects;

  const declaredCounts = [...text.matchAll(/\/Count\s+(\d+)\b/g)]
    .map((match) => Number(match[1]))
    .filter((count) => Number.isSafeInteger(count) && count > 0);
  return declaredCounts.length > 0 ? Math.max(...declaredCounts) : null;
}

export async function validateBulkImportFile(file: File): Promise<ValidatedBulkFile> {
  if (file.size < 1) throw new Error("EMPTY_FILE");
  if (file.size > MAX_BULK_IMPORT_FILE_BYTES) throw new Error("FILE_TOO_LARGE");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const mimeType = detectBulkFileType(bytes);
  if (!mimeType || !BULK_IMPORT_MIME_TYPES.includes(mimeType)) {
    throw new Error("UNSUPPORTED_FILE");
  }

  if (file.type && file.type !== mimeType) {
    throw new Error("FILE_TYPE_MISMATCH");
  }

  if (mimeType === "application/pdf") {
    const pages = countPdfPages(bytes);
    if (pages === null) throw new Error("PDF_PAGE_COUNT_UNKNOWN");
    if (pages > MAX_BULK_IMPORT_PDF_PAGES) throw new Error("PDF_TOO_MANY_PAGES");
  }

  return { bytes, mimeType };
}
