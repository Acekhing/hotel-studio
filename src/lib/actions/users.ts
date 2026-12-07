"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireProfile } from "@/lib/auth";
import { normalizeEmail } from "@/lib/email";
import { normalizeGhanaPhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import type { UserRow } from "@/types/database";

export type FormState = { ok: boolean; error?: string; message?: string };

const MANAGERS = ["SYSADMIN", "ADMIN", "MANAGER"] as const;
const roleSchema = z.enum(["ADMIN", "MANAGER", "STAFF"]);
const nameSchema = z.string().trim().min(2, "Enter a name").max(80);
const EMAIL_HINT = "Enter a valid email, or leave it blank";

/** Blank -> null. Filled in but invalid -> undefined. Otherwise the normalized address. */
function optionalEmail(raw: FormDataEntryValue | null): string | null | undefined {
  const text = String(raw ?? "").trim();
  if (!text) return null;
  return normalizeEmail(text) ?? undefined;
}

// Hierarchy is enforced in Postgres (create_profile / update_profile / set_user_email);
// these actions add input validation and the auth-user side of provisioning.

export async function createUser(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile(MANAGERS);

  const name = nameSchema.safeParse(formData.get("name"));
  const role = roleSchema.safeParse(formData.get("role"));
  const phone = normalizeGhanaPhone(String(formData.get("phone") ?? ""));
  const email = optionalEmail(formData.get("email"));
  if (!name.success) return { ok: false, error: name.error.issues[0].message };
  if (!role.success) return { ok: false, error: "Choose a role" };
  if (!phone) return { ok: false, error: "Enter a valid Ghana number, like 024 123 4567" };
  if (email === undefined) return { ok: false, error: EMAIL_HINT };

  // 1. Profile row, created as the caller so the database checks the hierarchy.
  const supabase = await createClient();
  const { data: profile, error } = await supabase
    .rpc("create_profile", { p_name: name.data, p_phone: phone, p_role: role.data, p_email: email })
    .single<UserRow>();
  if (error) return { ok: false, error: error.message };

  // 2. Matching auth user (phone pre-confirmed so OTP login works; sign-ups stay disabled).
  const admin = createAdminClient();
  const { data: created, error: authError } = await admin.auth.admin.createUser({
    phone,
    phone_confirm: true,
  });
  if (authError || !created.user) {
    await removeProfile(profile.id);
    console.error("createUser: auth user failed", authError?.code);
    return { ok: false, error: "Could not create the login for that number. Ask the system admin." };
  }

  // 3. Optional email login uses the same auth user.
  if (email) {
    const { error: emailError } = await admin.auth.admin.updateUserById(created.user.id, {
      email,
      email_confirm: true,
    });
    if (emailError) {
      await admin.auth.admin.deleteUser(created.user.id);
      await removeProfile(profile.id);
      return { ok: false, error: "Could not set up sign-in by email. Try again." };
    }
  }

  // 4. Link them.
  const { error: linkError } = await admin
    .from("users")
    .update({ auth_user_id: created.user.id })
    .eq("id", profile.id);
  if (linkError) {
    await admin.auth.admin.deleteUser(created.user.id);
    await removeProfile(profile.id);
    return { ok: false, error: "Could not finish creating the account. Try again." };
  }

  revalidatePath("/admin/users");
  const how = email ? `${phone} or ${email}` : phone;
  return { ok: true, message: `${name.data} added. They can now sign in with ${how}.` };
}

async function removeProfile(id: string) {
  // Only rows that never got linked to an auth user (used to roll back a failed create).
  await createAdminClient().from("users").delete().eq("id", id).is("auth_user_id", null);
}

export async function updateUser(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireProfile(MANAGERS);
  const id = z.uuid().safeParse(formData.get("id"));
  const name = nameSchema.safeParse(formData.get("name"));
  const role = roleSchema.safeParse(formData.get("role"));
  const email = optionalEmail(formData.get("email"));
  if (!id.success || !name.success || !role.success) return { ok: false, error: "Check the name and role" };
  if (email === undefined) return { ok: false, error: EMAIL_HINT };

  const supabase = await createClient();
  const { error: profileError } = await supabase.rpc("update_profile", {
    p_user_id: id.data,
    p_name: name.data,
    p_role: role.data,
  });
  if (profileError) return { ok: false, error: profileError.message };

  const { data: row, error: emailError } = await supabase
    .rpc("set_user_email", { p_user_id: id.data, p_email: email })
    .single<UserRow>();
  if (emailError) return { ok: false, error: emailError.message };

  // Keep the login email in step with the profile. (Clearing the email blocks email sign-in,
  // because the request step checks public.users.email.)
  if (email && row.auth_user_id) {
    const { error } = await createAdminClient().auth.admin.updateUserById(row.auth_user_id, {
      email,
      email_confirm: true,
    });
    if (error) return { ok: false, error: "Saved, but the sign-in email could not be updated. Try again." };
  }

  revalidatePath("/admin/users");
  return { ok: true, message: "Saved" };
}

export async function setUserActive(formData: FormData): Promise<void> {
  await requireProfile(MANAGERS);
  const id = z.uuid().parse(formData.get("id"));
  const active = formData.get("active") === "true";

  const supabase = await createClient();
  const { data: row, error } = await supabase
    .rpc("set_user_active", { p_user_id: id, p_active: active })
    .single<UserRow>();
  if (error) throw new Error(error.message);

  // Belt and braces: RLS already locks a deactivated user out; also ban the auth user so
  // their refresh token stops working and no new OTP is accepted.
  if (row.auth_user_id) {
    await createAdminClient().auth.admin.updateUserById(row.auth_user_id, {
      ban_duration: active ? "none" : "876000h",
    });
  }
  revalidatePath("/admin/users");
}
