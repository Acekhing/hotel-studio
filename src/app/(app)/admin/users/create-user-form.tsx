"use client";

import { useActionState, useEffect, useRef } from "react";
import { createUser, type FormState } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { ROLE_LABEL } from "@/lib/roles";
import type { Role } from "@/types/database";

const initial: FormState = { ok: false };

export function CreateUserForm({ roles }: { roles: Role[] }) {
  const [state, action, pending] = useActionState(createUser, initial);
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (state.ok) formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={action} className="grid gap-4 sm:grid-cols-2">
      <div className="space-y-2">
        <Label htmlFor="name">Full name</Label>
        <Input id="name" name="name" autoComplete="off" className="h-11" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="phone">Phone number</Label>
        <Input id="phone" name="phone" type="tel" inputMode="tel" placeholder="024 123 4567" className="h-11" required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="email">Email (optional)</Label>
        <Input
          id="email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="off"
          placeholder="for sign-in by email"
          className="h-11"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="role">Role</Label>
        <NativeSelect id="role" name="role" defaultValue={roles[roles.length - 1]} required>
          {roles.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex items-end sm:col-span-2">
        <Button type="submit" size="lg" className="w-full sm:w-auto" disabled={pending}>
          {pending ? "Adding…" : "Add person"}
        </Button>
      </div>
      <p role="status" aria-live="polite" className="text-sm sm:col-span-2">
        {state.error && <span className="text-destructive">{state.error}</span>}
        {state.ok && state.message && <span className="text-success">{state.message}</span>}
      </p>
    </form>
  );
}
