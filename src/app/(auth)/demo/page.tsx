import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ChevronRight, FlaskConical } from "lucide-react";
import { avatarTone, initials, RoleBadge } from "@/components/kit";
import { startDemo } from "@/lib/actions/demo";
import { demoModeEnabled } from "@/lib/env";
import { formatGhanaPhone } from "@/lib/phone";
import { createAdminClient } from "@/lib/supabase/admin";
import { cn } from "@/lib/utils";
import type { UserRow } from "@/types/database";

const ROLE_ORDER = { SYSADMIN: 0, ADMIN: 1, MANAGER: 2, STAFF: 3 } as const;
const ERRORS: Record<string, string> = {
  unavailable: "That person is not active or has no sign-in account yet.",
  failed: "Could not start the demo for that person. Check the server log.",
};

type Person = Pick<UserRow, "id" | "name" | "phone" | "role">;

export default async function DemoPage({ searchParams }: PageProps<"/demo">) {
  if (!demoModeEnabled()) notFound();
  const { error } = await searchParams;

  const { data } = await createAdminClient()
    .from("users")
    .select("id, name, phone, role")
    .eq("is_active", true)
    .neq("role", "SYSADMIN")
    .not("auth_user_id", "is", null);
  const people = ((data ?? []) as Person[]).sort(
    (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name),
  );
  const message = typeof error === "string" ? ERRORS[error] : undefined;

  return (
    <main className="flex min-h-dvh justify-center p-4 sm:items-center">
      <div className="flex w-full max-w-md flex-col gap-5">
        <Link
          href="/login"
          className="-ml-1 inline-flex h-10 w-fit items-center gap-1 rounded-md px-1 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back to sign in
        </Link>

        <div className="flex items-start gap-3">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-warning-soft text-warning">
            <FlaskConical className="size-6" aria-hidden />
          </span>
          <div>
            <h1 className="text-xl font-bold tracking-tight">Start demo</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Pick who to be. You go straight in as that person, with no code. Everything you do is saved for real.
            </p>
          </div>
        </div>

        {message && (
          <p role="alert" className="rounded-lg bg-destructive-soft px-3 py-2 text-sm font-medium text-destructive">
            {message}
          </p>
        )}

        <ul className="flex flex-col gap-2">
          {people.map((p) => (
            <li key={p.id}>
              <form action={startDemo}>
                <input type="hidden" name="id" value={p.id} />
                <button
                  type="submit"
                  className="flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <span
                    className={cn("flex size-11 shrink-0 items-center justify-center rounded-full font-bold", avatarTone[p.role])}
                    aria-hidden
                  >
                    {initials(p.name)}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{p.name}</span>
                    <span className="block text-sm tabular-nums text-muted-foreground">{formatGhanaPhone(p.phone)}</span>
                  </span>
                  <RoleBadge role={p.role} />
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </button>
              </form>
            </li>
          ))}
        </ul>
        {people.length === 0 && <p className="text-muted-foreground">No active people yet. Add someone on the Team page.</p>}
      </div>
    </main>
  );
}
