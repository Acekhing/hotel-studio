// Pure shift-reconciliation math. Mirrors public.close_shift in the database, which stays the
// source of truth; this module powers the live preview in the UI and is unit tested.
// Money is GHS. All arithmetic is done in hundredths to avoid float drift (0.1 + 0.2).

const toHundredths = (n: number) => Math.round(n * 100);
const fromHundredths = (n: number) => n / 100;

export type ShiftLine = {
  openingQty: number;
  addedQty: number;
  closingQty: number;
  sellingPrice: number;
};

export type ShiftStatus = "CLOSED" | "FLAGGED";

export function availableQty(openingQty: number, addedQty: number): number {
  return fromHundredths(toHundredths(openingQty) + toHundredths(addedQty));
}

/** Units sold = opening + added - closing. Throws if the count exceeds what was available. */
export function soldQty(line: Pick<ShiftLine, "openingQty" | "addedQty" | "closingQty">): number {
  const sold =
    toHundredths(line.openingQty) + toHundredths(line.addedQty) - toHundredths(line.closingQty);
  if (sold < 0) {
    throw new RangeError("Closing count is higher than the stock available");
  }
  return fromHundredths(sold);
}

/** True when the closing count is possible (0 <= closing <= opening + added). */
export function isClosingCountValid(
  line: Pick<ShiftLine, "openingQty" | "addedQty" | "closingQty">,
): boolean {
  if (!Number.isFinite(line.closingQty) || line.closingQty < 0) return false;
  return toHundredths(line.closingQty) <= toHundredths(line.openingQty) + toHundredths(line.addedQty);
}

export function expectedAmount(line: ShiftLine): number {
  const sold = toHundredths(soldQty(line));
  // sold (hundredths) * price (hundredths) = ten-thousandths; round to hundredths.
  return fromHundredths(Math.round((sold * toHundredths(line.sellingPrice)) / 100));
}

export function expectedRevenue(lines: ShiftLine[]): number {
  return fromHundredths(lines.reduce((sum, l) => sum + toHundredths(expectedAmount(l)), 0));
}

/** Variance = (cash + momo/card) - expected. Negative means a shortage. */
export function variance(expected: number, actualCash: number, actualMomoCard: number): number {
  return fromHundredths(
    toHundredths(actualCash) + toHundredths(actualMomoCard) - toHundredths(expected),
  );
}

/** Any shortage flags the shift for manager/owner review. */
export function shiftStatus(varianceGhs: number): ShiftStatus {
  return toHundredths(varianceGhs) < 0 ? "FLAGGED" : "CLOSED";
}

export function reconcile(lines: ShiftLine[], actualCash: number, actualMomoCard: number) {
  const expected = expectedRevenue(lines);
  const v = variance(expected, actualCash, actualMomoCard);
  return { expected, variance: v, status: shiftStatus(v) };
}

export function formatGhs(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  return `${sign}GHS ${Math.abs(amount).toLocaleString("en-GH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
