import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Role } from "@/types/database";

export type Profile = { id: string; name: string; phone: string; role: Role };

export const HOME_BY_ROLE: Record<Role, string> = {
  SYSADMIN: "/dashboard",
  ADMIN: "/dashboard",
  MANAGER: "/inventory",
  STAFF: "/shifts",
};

export const homeFor = (role: Role) => HOME_BY_ROLE[role];

/**
 * The signed-in user's active profile, or null. getClaims() verifies the JWT signature locally
 * (no Auth server round trip); the profile read goes through RLS, so a deactivated user gets null at once.
 */
export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const authUserId = claimsData?.claims?.sub;
  if (!authUserId) return null;

  const { data } = await supabase
    .from("users")
    .select("id, name, phone, role")
    .eq("auth_user_id", authUserId)
    .maybeSingle();
  return data as Profile | null;
});

/** Use at the top of every protected page / server action. Wrong role -> own home screen. */
export async function requireProfile(allowed?: readonly Role[]): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (allowed && !allowed.includes(profile.role)) redirect(homeFor(profile.role));
  return profile;
}

export const OWNER_ROLES = ["SYSADMIN", "ADMIN"] as const satisfies readonly Role[];
export const STOCK_ROLES = ["SYSADMIN", "ADMIN", "MANAGER"] as const satisfies readonly Role[];
export const ALL_ROLES = ["SYSADMIN", "ADMIN", "MANAGER", "STAFF"] as const satisfies readonly Role[];
