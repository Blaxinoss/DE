import { describe, expect, test } from "bun:test";
import { normalizeSearchTerm } from "./normalize-search-term";

describe("normalizeSearchTerm", () => {
  test("normalizes composed and decomposed German characters identically", () => {
    expect(normalizeSearchTerm("für", "de")).toBe(
      normalizeSearchTerm("fu\u0308r", "de"),
    );
  });

  test("normalizes compatibility characters, casing, and whitespace", () => {
    expect(normalizeSearchTerm("  ＨＥＬＬＯ\t WORLD  ", "en")).toBe("hello world");
  });
});
