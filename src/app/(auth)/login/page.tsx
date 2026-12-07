import { redirect } from "next/navigation";
import { Boxes, CircleAlert, ClipboardCheck, Package, ShieldCheck, Wallet } from "lucide-react";
import { getProfile, homeFor } from "@/lib/auth";
import { demoModeEnabled, emailLoginEnabled } from "@/lib/env";
import { LoginForm } from "./login-form";

const FEATURES = [
  { icon: Package, title: "Every bottle tracked", desc: "Store to bar to kitchen, with who moved what." },
  { icon: ClipboardCheck, title: "Blind shift counts", desc: "Staff count what is left. The app does the maths." },
  { icon: Wallet, title: "Cash vs stock, daily", desc: "Shortages are flagged the moment a shift closes." },
];

const delay = (ms: number) => ({ animationDelay: `${ms}ms` });

export default async function LoginPage() {
  const profile = await getProfile();
  if (profile) redirect(homeFor(profile.role));

  return (
    <main className="relative flex min-h-dvh flex-col overflow-hidden lg:flex-row">
      {/* Brand panel: hero on mobile, left column on desktop */}
      <section className="relative overflow-hidden bg-primary px-6 pt-10 pb-24 text-primary-foreground lg:flex lg:w-1/2 lg:flex-col lg:justify-between lg:p-12">
        <div aria-hidden className="pointer-events-none absolute inset-0">
          <div className="absolute -top-24 -left-24 size-80 rounded-full bg-success/30 blur-3xl" />
          <div className="absolute -right-20 bottom-0 size-96 rounded-full bg-role-manager/30 blur-3xl" />
          <div className="absolute inset-0 bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:20px_20px]" />
        </div>

        <div className="relative flex items-center gap-3 animate-rise">
          <span className="flex size-11 items-center justify-center rounded-2xl bg-primary-foreground text-primary">
            <Boxes className="size-6" aria-hidden />
          </span>
          <span className="leading-tight">
            <span className="block text-lg font-bold tracking-tight">Stock &amp; Cash Control</span>
            <span className="block text-sm opacity-70">Hotel Studio · F&amp;B operations</span>
          </span>
        </div>

        <div className="relative mt-8 flex flex-col gap-8 lg:mt-0">
          <p className="animate-rise text-3xl font-bold leading-tight tracking-tight text-balance lg:text-5xl" style={delay(80)}>
            Every bottle. Every cedi. <span className="text-success">Every shift.</span>
          </p>

          <ul className="hidden flex-col gap-4 lg:flex">
            {FEATURES.map(({ icon: Icon, title, desc }, i) => (
              <li key={title} className="flex items-start gap-3 animate-rise" style={delay(160 + i * 80)}>
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-foreground/10">
                  <Icon className="size-5" aria-hidden />
                </span>
                <span>
                  <span className="block font-semibold">{title}</span>
                  <span className="block text-sm opacity-70">{desc}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>

        {/* Illustrative shift results, decorative only */}
        <div aria-hidden className="relative hidden h-36 lg:block">
          <div className="animate-float absolute left-0 top-0 w-64 rounded-xl bg-card p-4 text-foreground shadow-2xl">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Bar · evening shift</span>
              <span className="inline-flex items-center gap-1 rounded-md bg-success-soft px-2 py-0.5 text-xs font-semibold text-success">
                <ShieldCheck className="size-3.5" /> Balanced
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums">GHS 1,930.00</p>
            <p className="text-xs text-muted-foreground">Cash + MoMo matches stock sold</p>
          </div>
          <div
            className="animate-float absolute top-12 left-56 w-56 rounded-xl bg-card p-4 text-foreground shadow-2xl"
            style={{ animationDelay: "-3s" }}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">Day shift</span>
              <span className="inline-flex items-center gap-1 rounded-md bg-destructive-soft px-2 py-0.5 text-xs font-semibold text-destructive">
                <CircleAlert className="size-3.5" /> Flagged
              </span>
            </div>
            <p className="mt-2 text-2xl font-bold tabular-nums text-destructive">-GHS 75.00</p>
            <p className="text-xs text-muted-foreground">Owner notified for sign-off</p>
          </div>
        </div>
      </section>

      {/* Form column */}
      <section className="relative z-10 -mt-16 flex flex-1 flex-col items-center px-4 pb-10 lg:mt-0 lg:justify-center lg:p-12">
        <div aria-hidden className="pointer-events-none absolute inset-0 hidden lg:block">
          <div className="absolute top-1/4 right-10 size-72 rounded-full bg-success/10 blur-3xl" />
          <div className="absolute bottom-10 left-10 size-72 rounded-full bg-role-manager/10 blur-3xl" />
        </div>
        <div className="relative flex w-full max-w-sm flex-col gap-6 animate-rise" style={delay(200)}>
          <LoginForm emailLoginEnabled={emailLoginEnabled()} demoEnabled={demoModeEnabled()} />
          <p className="text-balance text-center text-sm leading-relaxed text-muted-foreground">
            Invite-only access. Ask your manager or owner for an account.
          </p>
        </div>
      </section>
    </main>
  );
}
