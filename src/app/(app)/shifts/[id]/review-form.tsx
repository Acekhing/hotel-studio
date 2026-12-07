"use client";

import { useActionState } from "react";
import { reviewShift } from "@/lib/actions/shifts";
import type { FormState } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { FormStatus } from "@/components/form-status";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

const initial: FormState = { ok: false };

export function ReviewForm({ shiftId, flagged }: { shiftId: string; flagged: boolean }) {
  const [state, action, pending] = useActionState(reviewShift, initial);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="shift_id" value={shiftId} />
      <div className="space-y-2">
        <Label htmlFor="note">{flagged ? "What explains the shortage? (required)" : "Note (optional)"}</Label>
        <Textarea id="note" name="note" rows={3} maxLength={500} required={flagged} minLength={flagged ? 5 : undefined} />
      </div>
      <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
        {pending ? "Signing off…" : "Sign off this shift"}
      </Button>
      <FormStatus state={state} />
    </form>
  );
}
