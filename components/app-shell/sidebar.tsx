"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  Award, Bell, Cake, CalendarDays, CreditCard, Layers, LayoutDashboard, Menu, MessagesSquare,
  Rocket, Settings, Ticket, Tv, UserRound, Users, UsersRound, X, BookUser, LogOut, ChevronsUpDown,
} from "lucide-react";
import type { NavIcon, NavSection } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/ui/primitives";
import { LogoMark } from "@/components/brand/logo";

const ICONS: Record<NavIcon, typeof LayoutDashboard> = {
  dashboard: LayoutDashboard,
  calendar: CalendarDays,
  users: Users,
  layers: Layers,
  award: Award,
  messages: MessagesSquare,
  ticket: Ticket,
  cake: Cake,
  tv: Tv,
  team: UsersRound,
  settings: Settings,
  card: CreditCard,
  passport: BookUser,
  bell: Bell,
  rocket: Rocket,
};

export interface ShellAcademy {
  name: string;
  logoUrl: string | null;
}

export function Sidebar({
  sections,
  academy,
  userName,
  roleLabel,
  unread,
}: {
  sections: NavSection[];
  academy: ShellAcademy;
  userName: string;
  roleLabel: string;
  unread: number;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  const nav = (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-4" aria-label="Principal">
      {sections.map((section, i) => (
        <div key={i}>
          {section.title && <div className="mb-1.5 px-3 text-[11px] font-medium tracking-wider text-subtle uppercase">{section.title}</div>}
          <ul className="space-y-0.5">
            {section.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = item.exact
                ? pathname === item.href
                : [item.href, ...(item.match ?? [])].some((p) => pathname === p || pathname.startsWith(p + "/"));
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors",
                      active ? "bg-primary/10 font-medium text-primary" : "text-muted hover:bg-surface-2 hover:text-fg",
                    )}
                  >
                    <Icon className="size-[18px] shrink-0" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {item.icon === "bell" && unread > 0 && (
                      <span className="rounded-full bg-ember-500 px-1.5 text-[11px] font-semibold text-white">{unread > 99 ? "99+" : unread}</span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const header = (
    <Link href="/app" className="flex items-center gap-3 border-b border-line px-5 py-4" title="Trocar de academia">
      {academy.logoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={academy.logoUrl} alt="" className="size-9 rounded-lg object-cover" />
      ) : (
        <LogoMark size={36} />
      )}
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-semibold">{academy.name}</div>
        <div className="text-xs text-muted">MATFLOW</div>
      </div>
      <ChevronsUpDown className="size-4 text-subtle" />
    </Link>
  );

  const footer = (
    <div className="flex items-center gap-3 border-t border-line px-4 py-3">
      <Avatar name={userName} size={34} />
      <div className="min-w-0 flex-1">
        <div className="truncate text-sm font-medium">{userName}</div>
        <div className="truncate text-xs text-muted">{roleLabel}</div>
      </div>
      <form action="/auth/signout" method="post">
        <button className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg" aria-label="Sair" title="Sair">
          <LogOut className="size-4" />
        </button>
      </form>
    </div>
  );

  return (
    <>
      {/* Mobile top bar */}
      <div className="sticky top-0 z-30 flex items-center gap-3 border-b border-line bg-surface/85 px-4 py-3 backdrop-blur lg:hidden">
        <button onClick={() => setOpen(true)} className="rounded-lg p-1.5 text-muted hover:bg-surface-2" aria-label="Abrir menu">
          <Menu className="size-5" />
        </button>
        <span className="truncate text-sm font-semibold">{academy.name}</span>
        <Link href={sections.at(-1)?.items[0]?.href ?? "#"} className="relative ml-auto rounded-lg p-1.5 text-muted" aria-label="Notificações">
          <Bell className="size-5" />
          {unread > 0 && <span className="absolute top-1 right-1 size-2 rounded-full bg-ember-500" />}
        </Link>
      </div>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh flex-col border-r border-line bg-surface lg:flex">
        {header}
        {nav}
        {footer}
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-ink-950/60 backdrop-blur-sm animate-fade" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[82%] max-w-xs flex-col bg-surface shadow-2xl animate-rise">
            <button onClick={() => setOpen(false)} className="absolute top-4 right-3 rounded-lg p-1 text-muted" aria-label="Fechar menu">
              <X className="size-5" />
            </button>
            {header}
            {nav}
            {footer}
          </aside>
        </div>
      )}
    </>
  );
}

export function SidebarSkeleton() {
  return (
    <>
      <div className="h-14 border-b border-line lg:hidden" />
      <aside className="sticky top-0 hidden h-dvh flex-col gap-3 border-r border-line bg-surface p-5 lg:flex">
        <div className="mf-skeleton h-9 rounded-lg" />
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="mf-skeleton h-7 rounded-lg" />
        ))}
        <UserRound className="hidden" />
      </aside>
    </>
  );
}
