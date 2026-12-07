#!/usr/bin/env node
// Creates (or repairs) one demo person per role so "Start demo" can show what each role sees.
// Usage:
//   node --env-file=.env.local scripts/seed-demo-users.mjs
// Safe to re-run. The auth emails are @example.com placeholders: nothing is ever sent to them,
// and they are not stored on the profile, so email sign-in stays off for these people.
// To retire them later, deactivate them on the Team page.
import { createClient } from "@supabase/supabase-js";

const DEMO_USERS = [
  { name: "Ama Owusu (demo)", phone: "+233200000101", role: "ADMIN", email: "demo-owner@example.com" },
  { name: "Kofi Mensah (demo)", phone: "+233200000102", role: "MANAGER", email: "demo-manager@example.com" },
  { name: "Esi Boateng (demo)", phone: "+233200000103", role: "STAFF", email: "demo-staff@example.com" },
];

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
  process.exit(1);
}

const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

for (const u of DEMO_USERS) {
  const { data: existing, error: lookupError } = await supabase
    .from("users")
    .select("id, auth_user_id")
    .eq("phone", u.phone)
    .maybeSingle();
  if (lookupError) throw lookupError;

  let authUserId = existing?.auth_user_id ?? null;
  if (authUserId) {
    const { error } = await supabase.auth.admin.updateUserById(authUserId, { email: u.email, email_confirm: true });
    if (error) throw error;
  } else {
    const { data, error } = await supabase.auth.admin.createUser({
      phone: u.phone,
      phone_confirm: true,
      email: u.email,
      email_confirm: true,
    });
    if (error) throw error;
    authUserId = data.user.id;
  }

  const profile = { auth_user_id: authUserId, name: u.name, role: u.role, is_active: true };
  const { error } = existing
    ? await supabase.from("users").update(profile).eq("id", existing.id)
    : await supabase.from("users").insert({ ...profile, phone: u.phone });
  if (error) throw error;

  console.log(`${u.role.padEnd(7)} ready: ${u.name} ${u.phone}`);
}
