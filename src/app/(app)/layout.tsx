import Link from "next/link";
import { Boxes, FlaskConical, LogOut } from "lucide-react";
import { demoModeEnabled } from "@/lib/env";
import { AppNav } from "@/components/app-nav";
import { avatarTone, initials, RoleBadge } from "@/components/kit";
import { requireProfile } from "@/lib/auth";
import { signOut } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/database";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await requireProfile();

  return (
    <div className="flex min-h-dvh flex-col">
      {demoModeEnabled() && (
        <div className="flex items-center justify-center gap-2 bg-warning-soft px-4 py-1.5 text-sm font-medium text-warning">
          <FlaskConical className="size-4" aria-hidden />
          Demo mode
          <Link href="/demo" className="font-semibold underline underline-offset-4">
            Switch person
          </Link>
        </div>
      )}
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-5xl items-center gap-4 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
              <Boxes className="size-5" aria-hidden />
            </span>
            <span className="text-base font-bold leading-tight tracking-tight">
              Stock &amp; Cash
              <span className="block text-xs font-medium text-muted-foreground">Hotel Studio</span>
            </span>
          </div>
          <div className="hidden flex-1 md:block">
            <AppNav role={profile.role} variant="top" />
          </div>
          <div className="ml-auto">
            <UserMenu name={profile.name} role={profile.role} />
          </div>
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-5 pb-28 md:pb-8">{children}</main>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card pb-[env(safe-area-inset-bottom)] md:hidden">
        <AppNav role={profile.role} variant="bottom" />
      </div>
    </div>
  );
}

function UserMenu({ name, role }: { name: string; role: Role }) {
  return (
    <form action={signOut} className="flex items-center gap-2">
      <span className={cn("flex size-9 items-center justify-center rounded-full text-sm font-bold", avatarTone[role])} aria-hidden>
        {initials(name)}
      </span>
      <span className="hidden text-left leading-tight sm:block">
        <span className="block text-sm font-semibold">{name}</span>
        <RoleBadge role={role} />
      </span>
      <button
        type="submit"
        className="flex h-11 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
      >
        <LogOut className="size-4 shrink-0" aria-hidden />
        Sign out
      </button>
    </form>
  );
}
