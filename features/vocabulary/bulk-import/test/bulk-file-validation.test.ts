import { describe, expect, test } from "bun:test";
import { countPdfPages, detectBulkFileType } from "../bulk-file-validation";

describe("bulk file validation", () => {
  test("detects supported formats from their signatures", () => {
    expect(detectBulkFileType(new Uint8Array([0xff, 0xd8, 0xff, 0x00]))).toBe(
      "image/jpeg",
    );
    expect(
      detectBulkFileType(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
    ).toBe("image/png");
    expect(
      detectBulkFileType(
        new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]),
      ),
    ).toBe("image/webp");
  });

  test("counts page objects without confusing the Pages tree", () => {
    const pdf = new TextEncoder().encode(
      "%PDF-1.7 /Type /Pages /Count 2 /Type /Page /Type /Page",
    );
    expect(countPdfPages(pdf)).toBe(2);
  });
});
