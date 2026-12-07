"use client";

import { useState, useTransition } from "react";
import { openShift } from "@/lib/actions/shifts";
import { Button } from "@/components/ui/button";

export function StartShiftButton() {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  return (
    <div className="space-y-2">
      <Button
        size="lg"
        className="w-full sm:w-auto"
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const r = await openShift();
            setError(r.ok ? null : (r.error ?? "Could not start the shift"));
          })
        }
      >
        {pending ? "Starting…" : "Start shift"}
      </Button>
      <p role="alert" className="text-sm text-destructive">
        {error}
      </p>
    </div>
  );
}
