import "server-only";
import { z } from "zod";

// Read lazily so `next build` does not need secrets, and a missing one fails loudly where used.
const publicSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

const adminSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
});

const hookSchema = z.object({
  SUPABASE_SEND_SMS_HOOK_SECRET: z.string().startsWith("v1,whsec_"),
});

const hubtelSchema = z.object({
  HUBTEL_CLIENT_ID: z.string().min(1),
  HUBTEL_CLIENT_SECRET: z.string().min(1),
  // 11 characters max, approved by Hubtel.
  HUBTEL_SENDER_ID: z.string().min(1).max(11),
  // Business keys use sms.hubtel.com (PascalCase body); personal keys use smsc.hubtel.com.
  HUBTEL_ACCOUNT_TYPE: z.enum(["business", "personal"]).default("business"),
});

function parse<T extends z.ZodType>(schema: T, name: string): z.infer<T> {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const keys = result.error.issues.map((i) => i.path.join(".")).join(", ");
    throw new Error(`Missing or invalid environment variable(s) for ${name}: ${keys}`);
  }
  return result.data;
}

export const supabasePublicEnv = () => parse(publicSchema, "Supabase");
export const supabaseAdminEnv = () => parse(adminSchema, "Supabase admin");
export const smsHookEnv = () => parse(hookSchema, "Send SMS hook");
export const hubtelEnv = () => parse(hubtelSchema, "Hubtel");

/** Testing path: allow OTP sign-in by email. Keep false in production unless you need it. */
export const emailLoginEnabled = () => process.env.EMAIL_LOGIN_ENABLED === "true";

/** Testing path: sign in as any active person without a code. Anyone with the URL can do this, so never in production. */
export const demoModeEnabled = () => process.env.DEMO_MODE === "true";
