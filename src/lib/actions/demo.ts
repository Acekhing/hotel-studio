"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { homeFor } from "@/lib/auth";
import { demoModeEnabled } from "@/lib/env";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/types/database";

/**
 * Demo mode: start a real Supabase session for an active person without sending a code.
 * The admin API mints a one-time sign-in token that is verified here, so no email or SMS goes out.
 * Phone-only people get a placeholder auth email (example.com never receives mail).
 */
export async function startDemo(formData: FormData) {
  if (!demoModeEnabled()) redirect("/login");
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) redirect("/demo");

  const admin = createAdminClient();
  const { data: person } = await admin
    .from("users")
    .select("id, role, auth_user_id, is_active")
    .eq("id", id.data)
    .neq("role", "SYSADMIN")
    .maybeSingle<{ id: string; role: Role; auth_user_id: string | null; is_active: boolean }>();
  if (!person?.is_active || !person.auth_user_id) redirect("/demo?error=unavailable");

  const { data: authUser, error: getError } = await admin.auth.admin.getUserById(person.auth_user_id);
  if (getError || !authUser.user) redirect("/demo?error=unavailable");

  let email = authUser.user.email;
  if (!email) {
    email = `demo+${person.id}@example.com`;
    const { error } = await admin.auth.admin.updateUserById(person.auth_user_id, { email, email_confirm: true });
    if (error) {
      console.error("startDemo: could not set placeholder email:", error.status, error.code);
      redirect("/demo?error=failed");
    }
  }

  const { data: link, error: linkError } = await admin.auth.admin.generateLink({ type: "magiclink", email });
  if (linkError || !link.properties?.hashed_token) {
    console.error("startDemo: generateLink failed:", linkError?.status, linkError?.code);
    redirect("/demo?error=failed");
  }

  // verifyOtp overwrites the previous person's session cookies, so no separate signOut round trip.
  const supabase = await createClient();
  const { error: verifyError } = await supabase.auth.verifyOtp({
    token_hash: link.properties.hashed_token,
    type: "magiclink",
  });
  if (verifyError) {
    console.error("startDemo: verifyOtp failed:", verifyError.status, verifyError.code);
    redirect("/demo?error=failed");
  }

  redirect(homeFor(person.role));
}
