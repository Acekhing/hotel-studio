"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowDownToLine, ArrowUpFromLine, History, Package, SlidersHorizontal, Tag, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

// Icons are looked up by name here: components cannot be passed from a server layout to a client component.
const ICONS = { package: Package, in: ArrowDownToLine, out: ArrowUpFromLine, adjust: SlidersHorizontal, history: History, tag: Tag } satisfies Record<string, LucideIcon>;
export type SectionIcon = keyof typeof ICONS;
export type SectionTab = { href: string; label: string; icon: SectionIcon };

/** Tappable section buttons. The current section is filled dark; the rest look like buttons, not labels. */
export function SectionTabs({ tabs, label }: { tabs: SectionTab[]; label: string }) {
  const pathname = usePathname();
  const isActive = (href: string) => (href === "/inventory" ? pathname === href : pathname.startsWith(href));

  return (
    <nav aria-label={label} className="-mx-4 flex gap-2 overflow-x-auto px-4 pt-1 pb-2 md:mx-0 md:px-0">
      {tabs.map(({ href, label: text, icon }) => {
        const active = isActive(href);
        const Icon = ICONS[icon];
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-11 shrink-0 items-center gap-2 rounded-lg border px-4 text-sm font-semibold shadow-sm transition-colors",
              active
                ? "border-primary bg-primary text-primary-foreground"
                : "border-input bg-card text-foreground hover:bg-muted",
            )}
          >
            <Icon className="size-4" aria-hidden />
            {text}
          </Link>
        );
      })}
    </nav>
  );
}
