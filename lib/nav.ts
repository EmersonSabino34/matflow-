import type { AcademyContext } from "@/lib/auth/dal";

export type NavIcon =
  | "dashboard" | "calendar" | "users" | "layers" | "award" | "messages" | "ticket" | "cake"
  | "tv" | "team" | "settings" | "card" | "passport" | "bell" | "rocket";

export interface NavItem {
  href: string;
  label: string;
  icon: NavIcon;
  exact?: boolean;
  /** Other path prefixes that also highlight this item (pages grouped under it). */
  match?: string[];
}

export interface NavSection {
  title?: string;
  items: NavItem[];
}

export interface SectionTab {
  href: string;
  label: string;
}

/**
 * Pages grouped under one menu item and shown as tabs at the top of each page.
 * Keeping the menu short is the main simplification for academy managers.
 */
export function sectionTabs(ctx: AcademyContext, section: "classes" | "community" | "settings"): SectionTab[] {
  const base = `/a/${ctx.academy.slug}`;
  const has = (f: string) => ctx.features.has(f);
  switch (section) {
    case "classes":
      return has("classes")
        ? [
            { href: `${base}/schedule`, label: "Agenda" },
            { href: `${base}/classes`, label: "Turmas e horários" },
          ]
        : [];
    case "community":
      return [
        ...(has("community") ? [{ href: `${base}/community`, label: "Mural" }] : []),
        ...(has("events") ? [{ href: `${base}/events`, label: "Eventos" }] : []),
        ...(has("birthdays") ? [{ href: `${base}/birthdays`, label: "Aniversários" }] : []),
      ];
    case "settings":
      return ctx.isManager
        ? [
            { href: `${base}/settings`, label: "Academia" },
            { href: `${base}/team`, label: "Equipe e convites" },
            { href: `${base}/settings/qr`, label: "QR de check-in" },
            { href: `${base}/billing`, label: "Assinatura" },
            { href: `${base}/setup`, label: "Primeiros passos" },
          ]
        : [];
  }
}

/** Navigation filtered by the user's roles and the academy's plan features. */
export function buildNav(ctx: AcademyContext): NavSection[] {
  const base = `/a/${ctx.academy.slug}`;
  const has = (f: string) => ctx.features.has(f);
  const sections: NavSection[] = [];

  if (ctx.isStaff) {
    const community = sectionTabs(ctx, "community");
    sections.push({
      items: [
        { href: base, label: "Início", icon: "dashboard", exact: true },
        ...(has("classes")
          ? [{ href: `${base}/schedule`, label: "Aulas", icon: "calendar" as const, match: [`${base}/classes`, `${base}/sessions`] }]
          : []),
        { href: `${base}/students`, label: "Alunos", icon: "users" },
        ...(has("graduation") ? [{ href: `${base}/graduation`, label: "Graduação", icon: "award" as const }] : []),
        ...(community.length > 0
          ? [{ href: community[0].href, label: "Comunidade", icon: "messages" as const, match: community.map((t) => t.href) }]
          : []),
        ...(has("arena") && ctx.isManager ? [{ href: `${base}/arena`, label: "Telão", icon: "tv" as const }] : []),
        ctx.isManager
          ? { href: `${base}/settings`, label: "Configurações", icon: "settings", match: [`${base}/team`, `${base}/billing`, `${base}/setup`] }
          : { href: `${base}/team`, label: "Equipe", icon: "team" },
      ],
    });
    if (ctx.isFamily) {
      sections.push({ title: "Pessoal", items: [{ href: `${base}/me`, label: "Meu passaporte", icon: "passport" }] });
    }
  } else {
    sections.push({
      items: [
        { href: base, label: "Início", icon: "dashboard", exact: true },
        { href: `${base}/me`, label: "Passaporte", icon: "passport" },
        ...(has("classes") ? [{ href: `${base}/schedule`, label: "Horários", icon: "calendar" as const }] : []),
        ...(has("community") ? [{ href: `${base}/community`, label: "Mural", icon: "messages" as const }] : []),
        ...(has("events") ? [{ href: `${base}/events`, label: "Eventos", icon: "ticket" as const }] : []),
        ...(has("birthdays") ? [{ href: `${base}/birthdays`, label: "Aniversários", icon: "cake" as const }] : []),
      ],
    });
  }
  sections.push({ items: [{ href: `${base}/notifications`, label: "Notificações", icon: "bell" }] });
  return sections.filter((s) => s.items.length > 0);
}
