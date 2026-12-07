// Ghana phone helpers. Canonical form everywhere in the app and DB is E.164: +233XXXXXXXXX.

const GHANA_MOBILE = /^\+233[25]\d{8}$/;

/**
 * Accepts 024 123 4567, 0241234567, 241234567, 233241234567, +233 24 123 4567, etc.
 * Returns E.164 (+233241234567) or null when it is not a valid Ghana mobile number.
 */
export function normalizeGhanaPhone(input: string): string | null {
  const cleaned = input.replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(cleaned)) return null;

  let digits = cleaned.startsWith("+") ? cleaned.slice(1) : cleaned;
  if (digits.startsWith("233")) {
    digits = digits.slice(3);
  } else if (digits.startsWith("0")) {
    digits = digits.slice(1);
  }

  const e164 = `+233${digits}`;
  return GHANA_MOBILE.test(e164) ? e164 : null;
}

/** Hubtel wants the international number without "+" (e.g. 233241234567). */
export function toHubtelNumber(e164: string): string {
  return e164.replace(/^\+/, "");
}

/** Supabase may hand us "233..." or "+233..." depending on the call; always return E.164. */
export function fromSupabasePhone(phone: string): string {
  return phone.startsWith("+") ? phone : `+${phone}`;
}

/** +233241234567 -> +233 24 123 4567 (display only). */
export function formatGhanaPhone(e164: string): string {
  const m = /^\+233(\d{2})(\d{3})(\d{4})$/.exec(e164);
  return m ? `+233 ${m[1]} ${m[2]} ${m[3]}` : e164;
}
