export const MAX_BULK_IMPORT_ENTRIES = 200;
export const MAX_BULK_PASTED_TEXT_LENGTH = 50_000;
export const BULK_FUZZY_HEADWORD_LIMIT = 3;
export const BULK_GENERATION_BATCH_SIZE = 10;
export const MAX_BULK_IMPORT_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_BULK_IMPORT_PDF_PAGES = 3;

export const BULK_IMPORT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;
