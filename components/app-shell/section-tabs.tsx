import Link from "next/link";
import type { SectionTab } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** Tabs linking the pages grouped under one menu item (e.g. Agenda · Turmas). */
export function SectionTabs({ tabs, active }: { tabs: SectionTab[]; active: string }) {
  if (tabs.length < 2) return null;
  return (
    <nav aria-label="Seções" className="-mt-1 mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((t) => {
        const current = t.href === active;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={current ? "page" : undefined}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3.5 py-2.5 text-sm whitespace-nowrap transition-colors",
              current ? "border-primary font-semibold text-primary" : "border-transparent text-muted hover:text-fg",
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
