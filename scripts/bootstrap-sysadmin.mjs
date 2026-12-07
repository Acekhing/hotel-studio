#!/usr/bin/env node
// Creates (or repairs) the first SYSADMIN: a Supabase auth user + public.users profile.
// Usage:
//   node --env-file=.env.local scripts/bootstrap-sysadmin.mjs "+233XXXXXXXXX" "Your Name" [--email=you@example.com]
// --email also lets you sign in by email (only when EMAIL_LOGIN_ENABLED=true).
import { createClient } from "@supabase/supabase-js";

const args = process.argv.slice(2);
const emailFlag = args.find((a) => a.startsWith("--email="));
const [phoneArg, nameArg = "System Admin"] = args.filter((a) => !a.startsWith("--"));

const phone = (phoneArg ?? "").replace(/[\s\-()]/g, "");
if (!/^\+233[25]\d{8}$/.test(phone)) {
  console.error('Pass the phone in E.164 form, e.g. "+233241234567"');
  process.exit(1);
}

const email = emailFlag ? emailFlag.slice("--email=".length).trim().toLowerCase() : null;
if (email !== null && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("--email is not a valid address");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

const { data: existing, error: lookupError } = await supabase
  .from("users")
  .select("id, auth_user_id, role")
  .eq("phone", phone)
  .maybeSingle();
if (lookupError) throw lookupError;

let authUserId = existing?.auth_user_id ?? null;
if (!authUserId) {
  const { data, error } = await supabase.auth.admin.createUser(
    email ? { email, email_confirm: true } : { phone, phone_confirm: true },
  );
  if (error) throw error;
  authUserId = data.user.id;
} else if (email) {
  const { error } = await supabase.auth.admin.updateUserById(authUserId, { email, email_confirm: true });
  if (error) throw error;
}

const profile = { role: "SYSADMIN", is_active: true, ...(email ? { email } : {}) };
if (existing) {
  const { error } = await supabase.from("users").update({ auth_user_id: authUserId, ...profile }).eq("id", existing.id);
  if (error) throw error;
} else {
  const { error } = await supabase
    .from("users")
    .insert({ auth_user_id: authUserId, name: nameArg, phone, ...profile });
  if (error) throw error;
}
console.log(`SYSADMIN ready: ${phone}${email ? ` (email ${email})` : ""}`);
