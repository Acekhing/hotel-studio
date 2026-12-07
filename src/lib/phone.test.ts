import { describe, expect, it } from "vitest";
import { formatGhanaPhone, fromSupabasePhone, normalizeGhanaPhone, toHubtelNumber } from "./phone";

describe("normalizeGhanaPhone", () => {
  it.each([
    ["0241234567", "+233241234567"],
    ["024 123 4567", "+233241234567"],
    ["024-123-4567", "+233241234567"],
    ["241234567", "+233241234567"],
    ["233241234567", "+233241234567"],
    ["+233241234567", "+233241234567"],
    ["+233 (24) 123 4567", "+233241234567"],
    ["0541234567", "+233541234567"],
    ["0551234567", "+233551234567"],
    ["0201234567", "+233201234567"],
    ["0271234567", "+233271234567"],
  ])("%s -> %s", (input, expected) => {
    expect(normalizeGhanaPhone(input)).toBe(expected);
  });

  it.each(["", "abc", "024123456", "02412345678", "0141234567", "+1 202 555 0100", "0241234567x"])(
    "rejects %j",
    (input) => {
      expect(normalizeGhanaPhone(input)).toBeNull();
    },
  );
});

describe("other helpers", () => {
  it("formats for Hubtel without +", () => {
    expect(toHubtelNumber("+233241234567")).toBe("233241234567");
  });

  it("restores the + Supabase may strip", () => {
    expect(fromSupabasePhone("233241234567")).toBe("+233241234567");
    expect(fromSupabasePhone("+233241234567")).toBe("+233241234567");
  });

  it("formats for display", () => {
    expect(formatGhanaPhone("+233241234567")).toBe("+233 24 123 4567");
  });
});
