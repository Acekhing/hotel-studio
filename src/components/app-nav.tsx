"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ClipboardCheck, History, LayoutGrid, Package, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Role } from "@/types/database";

type NavItem = { href: string; label: string; icon: typeof Package; roles: Role[] };

const ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutGrid, roles: ["SYSADMIN", "ADMIN"] },
  { href: "/inventory", label: "Stock", icon: Package, roles: ["SYSADMIN", "ADMIN", "MANAGER"] },
  { href: "/shifts", label: "Shifts", icon: ClipboardCheck, roles: ["SYSADMIN", "ADMIN", "MANAGER", "STAFF"] },
  { href: "/admin/users", label: "Team", icon: Users, roles: ["SYSADMIN", "ADMIN", "MANAGER"] },
  { href: "/admin/audit", label: "Audit", icon: History, roles: ["SYSADMIN"] },
];

export function AppNav({ role, variant }: { role: Role; variant: "top" | "bottom" }) {
  const pathname = usePathname();
  const items = ITEMS.filter((i) => i.roles.includes(role));
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  if (variant === "top") {
    return (
      <nav aria-label="Main" className="flex items-center gap-1">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-lg px-3 text-sm font-semibold transition-colors",
                active ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className="size-4" aria-hidden />
              {label}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Main">
      <ul className="mx-auto grid max-w-3xl" style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}>
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(href);
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1 text-xs font-medium transition-colors",
                  active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "flex h-7 w-12 items-center justify-center rounded-full transition-colors",
                    active && "bg-primary text-primary-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden />
                </span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
