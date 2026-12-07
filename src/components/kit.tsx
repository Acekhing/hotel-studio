import { cn } from "@/lib/utils";
import { ROLE_LABEL } from "@/lib/roles";
import type { Role } from "@/types/database";

export type Tone = "neutral" | "success" | "warning" | "danger" | "admin" | "manager" | "dark";

const toneClasses: Record<Tone, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning",
  danger: "bg-destructive-soft text-destructive",
  admin: "bg-role-admin-soft text-role-admin",
  manager: "bg-role-manager-soft text-role-manager",
  dark: "bg-primary text-primary-foreground",
};

export function ToneBadge({ tone = "neutral", className, ...props }: React.ComponentProps<"span"> & { tone?: Tone }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 text-xs font-semibold tabular-nums [&>svg]:size-3.5",
        toneClasses[tone],
        className,
      )}
      {...props}
    />
  );
}

const roleTone: Record<Role, Tone> = { SYSADMIN: "dark", ADMIN: "admin", MANAGER: "manager", STAFF: "neutral" };

export function RoleBadge({ role }: { role: Role }) {
  return <ToneBadge tone={roleTone[role]}>{ROLE_LABEL[role]}</ToneBadge>;
}

export const avatarTone: Record<Role, string> = {
  SYSADMIN: "bg-primary text-primary-foreground",
  ADMIN: "bg-role-admin-soft text-role-admin",
  MANAGER: "bg-role-manager-soft text-role-manager",
  STAFF: "bg-muted text-foreground",
};

export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function SectionHeader({ title, action, id }: { title: string; action?: React.ReactNode; id?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <h2 id={id} className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </h2>
      {action}
    </div>
  );
}

export function StepHeading({ n, title, desc, id }: { n: number; title: string; desc?: string; id?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold tabular-nums text-primary-foreground">
        {n}
      </span>
      <div>
        <h2 id={id} className="font-semibold text-foreground">
          {title}
        </h2>
        {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
      </div>
    </div>
  );
}

export function PageTitle({ title, subtitle, action }: { title: string; subtitle?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-2xl font-bold tracking-tight">{title}</h1>
        {subtitle && <div className="text-sm text-muted-foreground">{subtitle}</div>}
      </div>
      {action}
    </div>
  );
}

/** Large − [value] + control. Value is a string so the field can be empty (not yet counted). */
export function Stepper({
  id,
  label,
  value,
  onChange,
  invalid,
  placeholder = "–",
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  placeholder?: string;
}) {
  const step = (delta: number) => onChange(String(Math.max(0, Number(value || 0) + delta)));
  return (
    <div
      className={cn(
        "flex h-14 items-stretch overflow-hidden rounded-lg border-2 bg-card focus-within:border-foreground",
        invalid ? "border-destructive" : "border-input",
      )}
    >
      <button
        type="button"
        aria-label={`Less ${label}`}
        onClick={() => step(-1)}
        disabled={value === "" || Number(value) <= 0}
        className="w-12 shrink-0 border-r border-border text-2xl font-medium hover:bg-muted disabled:opacity-30"
      >
        −
      </button>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min="0"
        step="0.01"
        placeholder={placeholder}
        aria-invalid={invalid || undefined}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "w-16 min-w-0 flex-1 bg-transparent text-center text-2xl font-bold tabular-nums placeholder:text-muted-foreground/50 focus:outline-none",
          invalid && "text-destructive",
        )}
      />
      <button
        type="button"
        aria-label={`More ${label}`}
        onClick={() => step(1)}
        className="w-12 shrink-0 border-l border-border text-2xl font-medium hover:bg-muted"
      >
        +
      </button>
    </div>
  );
}

export function MoneyInput({
  id,
  name,
  label,
  value,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-2">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm font-semibold text-muted-foreground">
          GHS
        </span>
        <input
          id={id}
          name={name}
          type="number"
          inputMode="decimal"
          min="0"
          step="0.01"
          required
          placeholder="0.00"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-14 w-full rounded-lg border border-input bg-card pr-3 pl-14 text-right text-xl font-bold tabular-nums placeholder:text-muted-foreground/50 focus:border-foreground focus:ring-2 focus:ring-ring/15 focus:outline-none"
        />
      </div>
    </div>
  );
}
