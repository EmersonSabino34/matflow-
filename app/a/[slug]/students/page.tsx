import Link from "next/link";
import { nowMs } from "@/lib/time";
import type { Metadata } from "next";
import { Plus, Search, Users } from "lucide-react";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { ageOn, formatCalendarDate, formatDate, todayIn } from "@/lib/format";
import { BUCKETS, signPaths } from "@/lib/storage";
import { Avatar, Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ButtonLink, buttonClass } from "@/components/ui/button";
import { Belt } from "@/components/belt";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Alunos" };

const STATUS: Record<string, { label: string; tone: "success" | "primary" | "warning" | "neutral" }> = {
  active: { label: "Ativo", tone: "success" },
  trial: { label: "Experimental", tone: "primary" },
  paused: { label: "Pausado", tone: "warning" },
  inactive: { label: "Inativo", tone: "neutral" },
};

const FILTERS = [
  { key: "", label: "Todos" },
  { key: "active", label: "Ativos" },
  { key: "trial", label: "Experimental" },
  { key: "paused", label: "Pausados" },
  { key: "inactive", label: "Inativos" },
  { key: "minors", label: "Menores" },
  { key: "inactive14", label: "Sem treinar 14+ dias" },
];

export default async function StudentsPage({ params, searchParams }: PageProps<"/a/[slug]/students">) {
  const { slug } = await params;
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const filter = typeof sp.filter === "string" ? sp.filter : "";
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("academy_students_overview", { p_academy: ctx.academy.id });
  if (error) throw new Error(error.message);

  const today = todayIn(ctx.academy.timezone);
  const cutoff = nowMs() - 14 * 86_400_000;
  const all = data ?? [];
  const rows = all.filter((s) => {
    if (q && !`${s.full_name} ${s.display_name ?? ""} ${s.email ?? ""}`.toLowerCase().includes(q)) return false;
    if (filter === "minors") return s.birth_date ? ageOn(s.birth_date, today) < 18 : false;
    if (filter === "inactive14") return s.status === "active" && s.last_present_at !== null && new Date(s.last_present_at).getTime() < cutoff;
    if (filter) return s.status === filter;
    return true;
  });
  const photos = await signPaths(supabase, BUCKETS.studentPhotos, rows.slice(0, 200).map((s) => s.photo_path));
  const base = `/a/${slug}`;
  const loc = { locale: ctx.academy.locale, timezone: ctx.academy.timezone };

  return (
    <div className="animate-rise">
      <PageHeader
        title="Alunos"
        description={`${all.filter((s) => s.status === "active").length} ativos · ${all.length} no total`}
        actions={
          <ButtonLink href={`${base}/students/new`}>
            <Plus className="size-4" /> Novo aluno
          </ButtonLink>
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <form className="relative flex-1" role="search">
          <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
          <input
            name="q"
            defaultValue={q}
            placeholder="Buscar por nome ou e-mail"
            className="h-10 w-full rounded-xl border border-line bg-surface pr-3 pl-9 text-sm focus:border-primary focus:outline-none"
          />
          {filter && <input type="hidden" name="filter" value={filter} />}
        </form>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <Link
              key={f.key}
              href={`${base}/students?${new URLSearchParams({ ...(q ? { q } : {}), ...(f.key ? { filter: f.key } : {}) })}`}
              className={cn(buttonClass(filter === f.key ? "primary" : "secondary", "sm"), "rounded-full")}
            >
              {f.label}
            </Link>
          ))}
        </div>
      </div>

      <Card className="overflow-hidden">
        {rows.length === 0 ? (
          <EmptyState
            icon={<Users className="size-5" />}
            title={all.length === 0 ? "Nenhum aluno cadastrado" : "Nenhum aluno encontrado"}
            description={all.length === 0 ? "Cadastre o primeiro aluno da academia." : "Ajuste a busca ou os filtros."}
            action={all.length === 0 && <ButtonLink href={`${base}/students/new`}>Cadastrar aluno</ButtonLink>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="mf-table">
              <thead>
                <tr>
                  <th>Aluno</th>
                  <th>Graduação</th>
                  <th className="hidden md:table-cell">Idade</th>
                  <th className="hidden lg:table-cell">Último treino</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <Link href={`${base}/students/${s.id}`} className="flex items-center gap-3">
                        <Avatar name={s.full_name} src={s.photo_path ? photos.get(s.photo_path) : null} size={36} />
                        <span className="min-w-0">
                          <span className="block truncate font-medium hover:text-primary">{s.full_name}</span>
                          <span className="block truncate text-xs text-muted">
                            {s.email ?? s.phone ?? "Sem contato"}
                            {s.has_account && " · conta ativa"}
                          </span>
                        </span>
                      </Link>
                    </td>
                    <td>
                      {s.rank_name ? (
                        <span className="flex items-center gap-2">
                          <Belt rank={{ name: s.rank_name, color_primary: s.color_primary!, color_secondary: s.color_secondary, bar_color: s.bar_color }} degree={s.degree ?? 0} maxDegrees={s.max_degrees ?? 4} size="sm" />
                          <span className="hidden text-xs text-muted xl:inline">{s.rank_name}</span>
                        </span>
                      ) : (
                        <span className="text-xs text-subtle">—</span>
                      )}
                    </td>
                    <td className="hidden text-muted md:table-cell">{s.birth_date ? `${ageOn(s.birth_date, today)} anos` : "—"}</td>
                    <td className="hidden text-muted lg:table-cell">{s.last_present_at ? formatDate(s.last_present_at, loc) : "—"}</td>
                    <td>
                      <Badge tone={STATUS[s.status].tone}>{STATUS[s.status].label}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <p className="mt-3 text-xs text-subtle">Matrícula mais antiga: {all.length ? formatCalendarDate(all.reduce((m, s) => (s.enrolled_at < m ? s.enrolled_at : m), all[0].enrolled_at), ctx.academy.locale) : "—"}</p>
    </div>
  );
}
