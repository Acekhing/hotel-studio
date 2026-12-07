"use client";

import { useFormStatus } from "react-dom";
import { ChevronRight, LoaderCircle } from "lucide-react";

export function DemoPersonButton({ children }: { children: React.ReactNode }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="group flex w-full items-center gap-3 rounded-xl border border-border bg-card p-3 text-left shadow-sm transition-colors hover:border-foreground/30 hover:bg-muted/40 focus-visible:outline-2 focus-visible:outline-ring disabled:border-foreground/30 disabled:bg-muted/40"
    >
      {children}
      {pending ? (
        <span className="flex shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <LoaderCircle className="size-5 animate-spin motion-reduce:animate-none" aria-hidden />
          Signing in…
        </span>
      ) : (
        <ChevronRight
          className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
          aria-hidden
        />
      )}
    </button>
  );
}
