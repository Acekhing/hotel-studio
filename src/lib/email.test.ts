import { describe, expect, it } from "vitest";
import { normalizeEmail } from "./email";

describe("normalizeEmail", () => {
  it("lowercases and trims", () => {
    expect(normalizeEmail("  Charles@Example.COM ")).toBe("charles@example.com");
  });

  it.each(["", "no-at-sign", "a@b", "two@@example.com", "spa ces@example.com"])("rejects %j", (input) => {
    expect(normalizeEmail(input)).toBeNull();
  });
});
