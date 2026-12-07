import { createBrowserClient } from "@supabase/ssr";

// Browser client. Only the public URL + anon key are ever exposed here.
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
