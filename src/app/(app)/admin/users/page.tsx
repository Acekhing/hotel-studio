import { Mail, Phone } from "lucide-react";
import { avatarTone, initials, PageTitle, RoleBadge, SectionHeader, ToneBadge } from "@/components/kit";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireProfile } from "@/lib/auth";
import { setUserActive } from "@/lib/actions/users";
import { formatGhanaPhone } from "@/lib/phone";
import { canManage, manageableRoles } from "@/lib/roles";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import type { UserRow } from "@/types/database";
import { CreateUserForm } from "./create-user-form";
import { EditUserForm } from "./edit-user-form";

const ROLE_ORDER = { SYSADMIN: 0, ADMIN: 1, MANAGER: 2, STAFF: 3 } as const;
type Person = Pick<UserRow, "id" | "name" | "phone" | "email" | "role" | "is_active">;

export default async function UsersPage() {
  const me = await requireProfile(["SYSADMIN", "ADMIN", "MANAGER"]);
  const creatable = manageableRoles(me.role);

  // RLS already limits the rows to what this role may see.
  const supabase = await createClient();
  const { data } = await supabase
    .from("users")
    .select("id, name, phone, email, role, is_active")
    .order("name");
  const users = ((data ?? []) as Person[]).sort(
    (a, b) => ROLE_ORDER[a.role] - ROLE_ORDER[b.role] || a.name.localeCompare(b.name),
  );

  return (
    <div className="flex flex-col gap-6">
      <PageTitle title="Team" subtitle={`${users.length} ${users.length === 1 ? "person" : "people"}`} />

      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold">Add someone</CardTitle>
          <CardDescription>
            They sign in with this phone number and an SMS code. Add an email too if they should be able to sign in
            by email. There is no public sign-up.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CreateUserForm roles={creatable} />
        </CardContent>
      </Card>

      <section aria-labelledby="people" className="flex flex-col gap-3">
        <SectionHeader id="people" title="People" />
        <ul className="grid gap-3 md:grid-cols-2">
          {users.map((u) => {
            const editable = canManage(me.role, u.role) && u.id !== me.id;
            return (
              <li key={u.id}>
                <Card className={cn("gap-3 p-4", !u.is_active && "opacity-60")}>
                  <div className="flex items-start gap-3">
                    <div
                      className={cn(
                        "flex size-12 shrink-0 items-center justify-center rounded-full text-base font-bold",
                        avatarTone[u.role],
                      )}
                      aria-hidden
                    >
                      {initials(u.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate font-semibold">
                          {u.name} {u.id === me.id && <span className="text-xs font-normal text-muted-foreground">(you)</span>}
                        </p>
                        <RoleBadge role={u.role} />
                      </div>
                      <a
                        href={`tel:${u.phone}`}
                        className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium tabular-nums"
                      >
                        <Phone className="size-3.5" aria-hidden />
                        {formatGhanaPhone(u.phone)}
                      </a>
                      {u.email && (
                        <p className="flex items-center gap-1.5 truncate text-sm text-muted-foreground">
                          <Mail className="size-3.5 shrink-0" aria-hidden />
                          {u.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-border pt-3">
                    <ToneBadge tone={u.is_active ? "success" : "neutral"}>{u.is_active ? "Active" : "Deactivated"}</ToneBadge>
                    {editable ? (
                      <form action={setUserActive}>
                        <input type="hidden" name="id" value={u.id} />
                        <input type="hidden" name="active" value={String(!u.is_active)} />
                        <button
                          type="submit"
                          className={cn(
                            "h-11 rounded-lg px-3 text-sm font-semibold transition-colors hover:bg-muted",
                            u.is_active ? "text-destructive" : "text-success",
                          )}
                        >
                          {u.is_active ? "Deactivate" : "Reactivate"}
                        </button>
                      </form>
                    ) : (
                      <span className="text-xs text-muted-foreground">{u.id === me.id ? "This is you" : "No permission"}</span>
                    )}
                  </div>

                  {editable && (
                    <details>
                      <summary className="cursor-pointer text-sm font-semibold">Edit details</summary>
                      <EditUserForm id={u.id} name={u.name} email={u.email} role={u.role} roles={creatable} />
                    </details>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
        {users.length === 0 && <p className="text-muted-foreground">No people yet.</p>}
      </section>
    </div>
  );
}
