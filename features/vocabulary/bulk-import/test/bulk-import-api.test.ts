import { beforeAll, describe, expect, mock, test } from "bun:test";

mock.module("server-only", () => ({}));

let extractBulkVocabulary: typeof import("@/app/api/vocabulary/bulk-extract/route").POST;

beforeAll(async () => {
  ({ POST: extractBulkVocabulary } =
    await import("@/app/api/vocabulary/bulk-extract/route"));
});

const url = "http://localhost/api/vocabulary/bulk-extract";

describe("bulk vocabulary extraction API boundaries", () => {
  test("rejects cross-origin uploads before reading the body", async () => {
    const response = await extractBulkVocabulary(
      new Request(url, {
        method: "POST",
        headers: {
          origin: "https://attacker.example",
          "content-type": "multipart/form-data; boundary=test",
        },
      }),
    );
    expect(response.status).toBe(403);
  });

  test("rejects oversized multipart uploads", async () => {
    const response = await extractBulkVocabulary(
      new Request(url, {
        method: "POST",
        headers: {
          "content-length": String(4 * 1024 * 1024 + 64 * 1024 + 1),
          "content-type": "multipart/form-data; boundary=test",
        },
      }),
    );
    expect(response.status).toBe(413);
  });

  test("requires multipart form data", async () => {
    const response = await extractBulkVocabulary(
      new Request(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      }),
    );
    expect(response.status).toBe(415);
  });
});
