import { SectionTabs, type SectionTab } from "@/components/section-tabs";
import { requireProfile } from "@/lib/auth";

export default async function InventoryLayout({ children }: { children: React.ReactNode }) {
  const me = await requireProfile(["SYSADMIN", "ADMIN", "MANAGER"]);
  const owner = me.role !== "MANAGER";
  const tabs: SectionTab[] = [
    { href: "/inventory", label: "Stock", icon: "package" },
    { href: "/inventory/stock-in", label: "Receive", icon: "in" },
    { href: "/inventory/transfer", label: "Send out", icon: "out" },
    { href: "/inventory/adjust", label: "Adjust", icon: "adjust" },
    { href: "/inventory/history", label: "History", icon: "history" },
    ...(owner ? [{ href: "/inventory/items", label: "Items & prices", icon: "tag" as const }] : []),
  ];

  return (
    <div className="space-y-4">
      <SectionTabs tabs={tabs} label="Stock sections" />
      {children}
    </div>
  );
}
