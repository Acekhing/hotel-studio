"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, FlaskConical, ShieldCheck } from "lucide-react";
import { requestEmailOtp, requestOtp, verifyEmailOtp, verifyOtp } from "@/lib/actions/auth";
import { cn } from "@/lib/utils";

type Channel = "phone" | "email";

const RESEND_SECONDS = 60;
const inputClass =
  "h-12 w-full rounded-lg border border-input bg-card px-3 text-base placeholder:text-muted-foreground/70 focus:border-foreground focus:ring-2 focus:ring-ring/15 focus:outline-none";
const primaryButton =
  "inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40";

/** 9 national digits (no leading 0) shown as "24 123 4567". */
function formatLocal(digits: string) {
  return [digits.slice(0, 2), digits.slice(2, 5), digits.slice(5, 9)].filter(Boolean).join(" ");
}

export function LoginForm({ emailLoginEnabled, demoEnabled }: { emailLoginEnabled: boolean; demoEnabled: boolean }) {
  const [channel, setChannel] = useState<Channel>("phone");
  const [step, setStep] = useState<"contact" | "code">("contact");
  const [local, setLocal] = useState("");
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState<string[]>(Array(6).fill(""));
  const [seconds, setSeconds] = useState(RESEND_SECONDS);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  const isPhone = channel === "phone";
  const contact = isPhone ? `+233${local}` : email.trim();
  const contactValid = isPhone ? local.length === 9 : email.includes("@");
  const codeValue = code.join("");

  useEffect(() => {
    if (step !== "code" || seconds <= 0) return;
    const t = setTimeout(() => setSeconds((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [step, seconds]);

  function switchChannel(next: Channel) {
    setChannel(next);
    setStep("contact");
    setCode(Array(6).fill(""));
    setError(null);
  }

  function send(e?: FormEvent) {
    e?.preventDefault();
    if (!contactValid) return;
    setError(null);
    startTransition(async () => {
      const result = isPhone ? await requestOtp(contact) : await requestEmailOtp(contact);
      if (result.ok) {
        setSentTo(result.contact ?? contact);
        setCode(Array(6).fill(""));
        setSeconds(RESEND_SECONDS);
        setStep("code");
        requestAnimationFrame(() => boxes.current[0]?.focus());
      } else {
        setError(result.error ?? "Something went wrong.");
      }
    });
  }

  function verify(e: FormEvent) {
    e.preventDefault();
    if (codeValue.length !== 6) return;
    setError(null);
    startTransition(async () => {
      // On success the server action redirects, so we only handle the failure case here.
      const result = isPhone ? await verifyOtp(sentTo, codeValue) : await verifyEmailOtp(sentTo, codeValue);
      if (result && !result.ok) setError(result.error ?? "Something went wrong.");
    });
  }

  function setDigit(i: number, raw: string) {
    const digits = raw.replace(/\D/g, "");
    if (!digits) {
      setCode((c) => c.map((v, idx) => (idx === i ? "" : v)));
      return;
    }
    setCode((c) => {
      const next = [...c];
      digits
        .slice(0, 6 - i)
        .split("")
        .forEach((d, k) => (next[i + k] = d));
      return next;
    });
    boxes.current[Math.min(i + digits.length, 5)]?.focus();
  }

  function onKeyDown(i: number, e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Backspace" && !code[i] && i > 0) boxes.current[i - 1]?.focus();
    if (e.key === "ArrowLeft" && i > 0) boxes.current[i - 1]?.focus();
    if (e.key === "ArrowRight" && i < 5) boxes.current[i + 1]?.focus();
  }

  // Demo mode: the demo button is the only way in, so the phone form is hidden.
  if (demoEnabled) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xl shadow-primary/5">
        <div className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="text-lg font-semibold">Start demo</h1>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Testing mode. Pick a profile to see what that person sees. No code is needed.
            </p>
          </div>
          <Link
            href="/demo"
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-base font-semibold text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <FlaskConical className="size-5" aria-hidden />
            Start demo
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-xl shadow-primary/5">
        {step === "contact" ? (
          <form onSubmit={send} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <h1 className="text-lg font-semibold">Sign in</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                {isPhone
                  ? "Enter your registered phone number and we'll text you a 6-digit code."
                  : "Enter your registered email and we'll send you a 6-digit code."}
              </p>
            </div>

            {isPhone ? (
              <div className="flex flex-col gap-2">
                <label htmlFor="phone" className="text-sm font-medium">
                  Phone number
                </label>
                <div className="flex gap-2">
                  <span className="flex h-12 shrink-0 items-center gap-2 rounded-lg border border-input bg-muted px-3 text-base font-semibold tabular-nums">
                    <span aria-hidden className="flex h-4 w-6 flex-col overflow-hidden rounded-sm">
                      <span className="flex-1 bg-destructive" />
                      <span className="relative flex flex-1 items-center justify-center bg-warning">
                        <span className="text-[7px] leading-none text-primary">★</span>
                      </span>
                      <span className="flex-1 bg-success" />
                    </span>
                    +233
                  </span>
                  <input
                    id="phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    placeholder="24 123 4567"
                    value={formatLocal(local)}
                    onChange={(e) =>
                      setLocal(e.target.value.replace(/\D/g, "").replace(/^(233|0)/, "").slice(0, 9))
                    }
                    className={cn(inputClass, "text-lg font-medium tracking-wide tabular-nums")}
                    aria-describedby="phone-help"
                    autoFocus
                  />
                </div>
                <p id="phone-help" className="text-xs text-muted-foreground">
                  9 digits, without the leading 0
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                <label htmlFor="email" className="text-sm font-medium">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={inputClass}
                  autoFocus
                />
              </div>
            )}

            <button type="submit" disabled={pending || !contactValid} className={primaryButton}>
              {pending ? "Sending…" : isPhone ? "Send SMS code" : "Send email code"}
            </button>
          </form>
        ) : (
          <form onSubmit={verify} className="flex flex-col gap-5">
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => switchChannel(channel)}
                className="-ml-1 mb-1 inline-flex h-8 w-fit items-center gap-1 rounded-md px-1 text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                <ArrowLeft className="size-4" aria-hidden />
                {isPhone ? "Change number" : "Change email"}
              </button>
              <h1 className="text-lg font-semibold">Enter verification code</h1>
              <p className="text-sm leading-relaxed text-muted-foreground">
                If <span className="font-semibold text-foreground tabular-nums">{sentTo}</span> is registered, a code is
                on its way {isPhone ? "by SMS" : "by email"}.
              </p>
            </div>

            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">6-digit code</legend>
              <div className="grid grid-cols-6 gap-2">
                {code.map((digit, i) => (
                  <input
                    key={i}
                    ref={(el) => {
                      boxes.current[i] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={i === 0 ? "one-time-code" : "off"}
                    aria-label={`Digit ${i + 1}`}
                    value={digit}
                    onChange={(e) => setDigit(i, e.target.value)}
                    onKeyDown={(e) => onKeyDown(i, e)}
                    onFocus={(e) => e.target.select()}
                    className={cn(
                      "h-14 w-full rounded-lg border bg-card text-center text-2xl font-bold tabular-nums focus:border-foreground focus:ring-2 focus:ring-ring/15 focus:outline-none",
                      digit ? "border-foreground" : "border-input",
                    )}
                  />
                ))}
              </div>
            </fieldset>

            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Didn&apos;t get it?</span>
              {seconds > 0 ? (
                <span className="font-medium tabular-nums text-muted-foreground" aria-live="polite">
                  Resend in 0:{String(seconds).padStart(2, "0")}
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => send()}
                  disabled={pending}
                  className="h-10 rounded-md px-2 font-semibold underline underline-offset-4"
                >
                  Resend code
                </button>
              )}
            </div>

            <button type="submit" disabled={pending || codeValue.length !== 6} className={primaryButton}>
              <ShieldCheck className="size-5" aria-hidden />
              {pending ? "Checking…" : "Verify and sign in"}
            </button>
          </form>
        )}

        <p role="alert" aria-live="polite" className="mt-3 min-h-5 text-sm text-destructive empty:mt-0 empty:min-h-0">
          {error}
        </p>
      </div>

      {demoEnabled && step === "contact" && (
        <Link
          href="/demo"
          className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-lg border border-border bg-card px-4 text-base font-semibold transition-colors hover:bg-muted"
        >
          <FlaskConical className="size-5 text-warning" aria-hidden />
          Start demo
        </Link>
      )}

      {emailLoginEnabled && step === "contact" && (
        <button
          type="button"
          disabled={pending}
          onClick={() => switchChannel(isPhone ? "email" : "phone")}
          className="h-10 text-sm font-semibold underline underline-offset-4"
        >
          {isPhone ? "Sign in with email (testing)" : "Sign in with phone instead"}
        </button>
      )}
    </div>
  );
}
