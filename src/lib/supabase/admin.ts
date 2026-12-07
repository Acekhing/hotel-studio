import "server-only";
import { createClient } from "@supabase/supabase-js";
import { supabaseAdminEnv, supabasePublicEnv } from "@/lib/env";

/**
 * Service-role client: bypasses RLS. Use ONLY in server code that has already
 * authorized the caller (user provisioning, SMS hook, login pre-check).
 */
export function createAdminClient() {
  const url = supabasePublicEnv().NEXT_PUBLIC_SUPABASE_URL;
  const key = supabaseAdminEnv().SUPABASE_SERVICE_ROLE_KEY;
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });
}
