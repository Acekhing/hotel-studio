import { describe, expect, it } from "vitest";
import {
  availableQty,
  expectedAmount,
  expectedRevenue,
  formatGhs,
  isClosingCountValid,
  reconcile,
  shiftStatus,
  soldQty,
  variance,
} from "./calculations";

const club = { openingQty: 24, addedQty: 12, closingQty: 26, sellingPrice: 25 };
const star = { openingQty: 24, addedQty: 0, closingQty: 20, sellingPrice: 25 };

describe("soldQty", () => {
  it("is opening + added - closing", () => {
    expect(soldQty(club)).toBe(10);
    expect(soldQty(star)).toBe(4);
  });

  it("throws when closing exceeds what was available", () => {
    expect(() => soldQty({ ...club, closingQty: 37 })).toThrow(RangeError);
  });

  it("handles fractional quantities without float drift", () => {
    expect(soldQty({ openingQty: 0.3, addedQty: 0, closingQty: 0.1 })).toBe(0.2);
  });
});

describe("availableQty / isClosingCountValid", () => {
  it("adds opening and received stock", () => {
    expect(availableQty(24, 12)).toBe(36);
  });

  it("accepts 0..available and rejects the rest", () => {
    expect(isClosingCountValid(club)).toBe(true);
    expect(isClosingCountValid({ ...club, closingQty: 0 })).toBe(true);
    expect(isClosingCountValid({ ...club, closingQty: 36 })).toBe(true);
    expect(isClosingCountValid({ ...club, closingQty: 36.01 })).toBe(false);
    expect(isClosingCountValid({ ...club, closingQty: -1 })).toBe(false);
    expect(isClosingCountValid({ ...club, closingQty: Number.NaN })).toBe(false);
  });
});

describe("expected revenue", () => {
  it("multiplies units sold by the price snapshot", () => {
    expect(expectedAmount(club)).toBe(250);
    expect(expectedAmount(star)).toBe(100);
    expect(expectedRevenue([club, star])).toBe(350);
  });

  it("rounds to pesewas", () => {
    expect(expectedAmount({ openingQty: 3, addedQty: 0, closingQty: 0, sellingPrice: 3.33 })).toBe(9.99);
  });
});

describe("variance and status", () => {
  it("matches the database example: 300 collected vs 350 expected", () => {
    const r = reconcile([club, star], 200, 100);
    expect(r).toEqual({ expected: 350, variance: -50, status: "FLAGGED" });
  });

  it("exact match is not flagged", () => {
    expect(reconcile([club, star], 250, 100)).toMatchObject({ variance: 0, status: "CLOSED" });
  });

  it("overage is not flagged", () => {
    expect(reconcile([club, star], 300, 100)).toMatchObject({ variance: 50, status: "CLOSED" });
  });

  it("sums cash and momo exactly", () => {
    expect(variance(0.3, 0.1, 0.2)).toBe(0);
  });

  it("flags any shortage, even one pesewa", () => {
    expect(shiftStatus(-0.01)).toBe("FLAGGED");
    expect(shiftStatus(0)).toBe("CLOSED");
  });
});

describe("formatGhs", () => {
  it("formats with sign and 2 decimals", () => {
    expect(formatGhs(1234.5)).toBe("GHS 1,234.50");
    expect(formatGhs(-50)).toBe("-GHS 50.00");
  });
});
