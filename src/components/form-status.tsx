import type { FormState } from "@/lib/actions/users";

export function FormStatus({ state }: { state: FormState }) {
  return (
    <p role="status" aria-live="polite" className="min-h-5 text-sm">
      {state.error && <span className="text-destructive">{state.error}</span>}
      {state.ok && state.message && <span className="text-success">{state.message}</span>}
    </p>
  );
}
