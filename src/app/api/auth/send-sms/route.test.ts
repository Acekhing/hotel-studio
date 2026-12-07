import { beforeEach, describe, expect, it, vi } from "vitest";
import { Webhook } from "standardwebhooks";

vi.mock("server-only", () => ({}));

const sendSms = vi.fn();
vi.mock("@/lib/hubtel", () => ({
  HubtelError: class HubtelError extends Error {},
  otpMessage: (code: string) => `code ${code}`,
  sendSms: (...args: unknown[]) => sendSms(...args),
}));

let profile: { id: string; is_active: boolean } | null = null;
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({ maybeSingle: async () => ({ data: profile, error: null }) }),
      }),
    }),
  }),
}));

const SECRET_B64 = Buffer.from("test-secret-test-secret-test-sec").toString("base64");

async function call(body: unknown, { sign = true }: { sign?: boolean } = {}) {
  const { POST } = await import("./route");
  const payload = JSON.stringify(body);
  const id = "msg_1";
  const ts = new Date();
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (sign) {
    headers["webhook-id"] = id;
    headers["webhook-timestamp"] = String(Math.floor(ts.getTime() / 1000));
    headers["webhook-signature"] = new Webhook(SECRET_B64).sign(id, ts, payload);
  }
  return POST(new Request("http://localhost/api/auth/send-sms", { method: "POST", headers, body: payload }));
}

const event = (phone = "+233241234567") => ({ user: { phone }, sms: { otp: "123456" } });

beforeEach(() => {
  sendSms.mockReset();
  sendSms.mockResolvedValue({});
  profile = { id: "u1", is_active: true };
  process.env.SUPABASE_SEND_SMS_HOOK_SECRET = `v1,whsec_${SECRET_B64}`;
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service";
});

describe("POST /api/auth/send-sms", () => {
  it("rejects unsigned requests without sending anything", async () => {
    const res = await call(event(), { sign: false });
    expect(res.status).toBe(401);
    expect(sendSms).not.toHaveBeenCalled();
  });

  it("does not text numbers that are not provisioned", async () => {
    profile = null;
    const res = await call(event());
    expect(res.status).toBe(403);
    expect(sendSms).not.toHaveBeenCalled();
  });

  it("does not text deactivated users", async () => {
    profile = { id: "u1", is_active: false };
    const res = await call(event());
    expect(res.status).toBe(403);
    expect(sendSms).not.toHaveBeenCalled();
  });

  it("rejects malformed payloads", async () => {
    const res = await call({ user: { phone: "+233241234567" }, sms: { otp: "12" } });
    expect(res.status).toBe(400);
    expect(sendSms).not.toHaveBeenCalled();
  });

  it("sends the OTP to an active user, adding the + Supabase may omit", async () => {
    const res = await call(event("233241234567"));
    expect(res.status).toBe(200);
    expect(sendSms).toHaveBeenCalledWith("+233241234567", "code 123456");
  });

  it("returns a hook error when Hubtel fails", async () => {
    sendSms.mockRejectedValue(new Error("boom"));
    const res = await call(event());
    expect(res.status).toBe(502);
    expect(await res.json()).toEqual({ error: { http_code: 502, message: expect.any(String) } });
  });
});
