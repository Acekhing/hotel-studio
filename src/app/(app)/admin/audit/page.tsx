import { Card, CardContent } from "@/components/ui/card";
import { requireProfile } from "@/lib/auth";
import { formatDateTime } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

type AuditRow = {
  id: number;
  action: string;
  entity: string;
  created_at: string;
  after_data: Record<string, unknown> | null;
  actor: { name: string } | { name: string }[] | null;
};

export default async function AuditPage() {
  await requireProfile(["SYSADMIN", "ADMIN"]);
  const supabase = await createClient();
  const { data } = await supabase
    .from("audit_log")
    .select("id, action, entity, created_at, after_data, actor:users!actor_id(name)")
    .order("created_at", { ascending: false })
    .limit(100);
  const rows = (data ?? []) as unknown as AuditRow[];

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Audit log</h1>
      <p className="text-sm text-muted-foreground">Every stock, price, shift and user change, newest first. Read-only.</p>
      <Card>
        <CardContent>
          <ul className="divide-y">
            {rows.map((r) => {
              const actor = Array.isArray(r.actor) ? r.actor[0] : r.actor;
              return (
                <li key={r.id} className="flex justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0">
                    <p className="font-mono font-medium">{r.action}</p>
                    <p className="text-muted-foreground">by {actor?.name ?? "system"}</p>
                  </div>
                  <p className="shrink-0 text-muted-foreground">{formatDateTime(r.created_at)}</p>
                </li>
              );
            })}
            {rows.length === 0 && <li className="py-2 text-sm text-muted-foreground">Nothing logged yet.</li>}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
