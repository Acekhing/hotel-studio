import "server-only";
import { hubtelEnv } from "@/lib/env";
import { toHubtelNumber } from "@/lib/phone";

// Hubtel SMS API (verified against code.hubtel.com/docs/guides/sms):
//   Business:  POST https://sms.hubtel.com/v1/messages/send   body { From, To, Content }
//   Personal:  POST https://smsc.hubtel.com/v1/messages/send  body { from, to, content } (5 req/min)
// Auth is HTTP Basic (Client ID : Client Secret). `status: 0` in the response means accepted.

export class HubtelError extends Error {
  constructor(
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "HubtelError";
  }
}

type HubtelResponse = { status?: number; statusDescription?: string | null; messageId?: string };

export async function sendSms(toE164: string, content: string): Promise<{ messageId?: string }> {
  const env = hubtelEnv();
  const business = env.HUBTEL_ACCOUNT_TYPE === "business";
  const url = business
    ? "https://sms.hubtel.com/v1/messages/send"
    : "https://smsc.hubtel.com/v1/messages/send";
  const to = toHubtelNumber(toE164);
  const body = business
    ? { From: env.HUBTEL_SENDER_ID, To: to, Content: content }
    : { from: env.HUBTEL_SENDER_ID, to, content };

  const auth = Buffer.from(`${env.HUBTEL_CLIENT_ID}:${env.HUBTEL_CLIENT_SECRET}`).toString("base64");

  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
  } catch {
    throw new HubtelError("Could not reach Hubtel");
  }

  const data = (await res.json().catch(() => ({}))) as HubtelResponse;
  if (!res.ok) {
    // 402 = out of SMS credit; 401/403 = bad keys or unapproved sender ID. Never include content.
    throw new HubtelError(`Hubtel rejected the request (HTTP ${res.status})`, res.status);
  }
  if (data.status !== 0) {
    throw new HubtelError(`Hubtel did not accept the message (status ${data.status ?? "unknown"})`);
  }
  return { messageId: data.messageId };
}

export const otpMessage = (code: string) =>
  `Your Hotel Control login code is ${code}. Do not share it with anyone.`;
