const TZ = "Africa/Accra";

/** 24.00 -> "24", 2.5 -> "2.5". Quantities are numeric(10,2) in the database. */
export function formatQty(n: number | string): string {
  return Number(n).toLocaleString("en-GH", { maximumFractionDigits: 2 });
}

export function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("en-GH", {
    timeZone: TZ,
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GH", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" }).format(
    new Date(iso),
  );
}
