"use client";

import { useActionState } from "react";
import { updateUser, type FormState } from "@/lib/actions/users";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { ROLE_LABEL } from "@/lib/roles";
import type { Role } from "@/types/database";

const initial: FormState = { ok: false };

export function EditUserForm({
  id,
  name,
  email,
  role,
  roles,
}: {
  id: string;
  name: string;
  email: string | null;
  role: Role;
  roles: Role[];
}) {
  const [state, action, pending] = useActionState(updateUser, initial);
  return (
    <form action={action} className="mt-3 grid gap-2 sm:grid-cols-2">
      <input type="hidden" name="id" value={id} />
      <Input name="name" defaultValue={name} aria-label="Name" className="h-11" required />
      <NativeSelect name="role" defaultValue={role} aria-label="Role">
        {roles.map((r) => (
          <option key={r} value={r}>
            {ROLE_LABEL[r]}
          </option>
        ))}
      </NativeSelect>
      <Input
        name="email"
        type="email"
        inputMode="email"
        defaultValue={email ?? ""}
        placeholder="Email (optional, for sign-in by email)"
        aria-label="Email (optional)"
        className="h-11 sm:col-span-2"
      />
      <Button type="submit" className="sm:col-span-2 sm:w-auto" disabled={pending}>
        {pending ? "Saving…" : "Save"}
      </Button>
      <p role="status" aria-live="polite" className="text-sm sm:col-span-2">
        {state.error && <span className="text-destructive">{state.error}</span>}
        {state.ok && <span className="text-success">{state.message}</span>}
      </p>
    </form>
  );
}
