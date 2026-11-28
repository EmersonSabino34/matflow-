import Link from "next/link";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import type { Metadata } from "next";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { getAcademyContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { ensureUpcomingSessions, localRangeToUtc } from "@/lib/domain/sessions";
import { getStaff } from "@/lib/domain/academy-data";
import { addDays, formatCalendarDate, formatTime, startOfWeek, todayIn, zonedParts } from "@/lib/format";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { buttonClass } from "@/components/ui/button";
import { ActionForm } from "@/components/action-form";
import { Field, Input, Select } from "@/components/ui/form";
import { FeatureGate } from "@/components/feature-gate";
import { cn } from "@/lib/utils";
import { createSpecialSession } from "../sessions/actions";

export const metadata: Metadata = { title: "Agenda" };

export default async function SchedulePage({ params, searchParams }: PageProps<"/a/[slug]/schedule">) {
  const { slug } = await params;
  const sp = await searchParams;
  const ctx = await getAcademyContext(slug);
  if (!ctx.features.has("classes")) return <FeatureGate slug={slug} feature="Agenda" />;
  const supabase = await createClient();
  const { academy } = ctx;
  const tz = academy.timezone;
  const today = todayIn(tz);
  const view = sp.view === "month" ? "month" : "week";
  const anchor = typeof sp.week === "string" && /^\d{4}-\d{2}-\d{2}$/.test(sp.week) ? sp.week : today;

  let from: string;
  let to: string;
  if (view === "month") {
    const first = `${anchor.slice(0, 7)}-01`;
    from = startOfWeek(first);
    const nextMonth = new Date(Date.UTC(Number(anchor.slice(0, 4)), Number(anchor.slice(5, 7)), 1)).toISOString().slice(0, 10);
    to = addDays(startOfWeek(addDays(nextMonth, -1)), 7);
  } else {
    from = startOfWeek(anchor);
    to = addDays(from, 7);
  }

  if (ctx.isStaff) await ensureUpcomingSessions(supabase, academy.id, tz);
  const range = localRangeToUtc(from, to, tz);
  const [{ data: sessions }, staff, { data: classes }] = await Promise.all([
    supabase
      .from("class_sessions")
      .select("id, starts_at, ends_at, status, title, is_special, instructor_user_id, class:classes(id, name, color, capacity)")
      .eq("academy_id", academy.id)
      .gte("starts_at", range.from)
      .lt("starts_at", range.to)
      .order("starts_at"),
    ctx.isStaff ? getStaff(supabase, academy.id) : Promise.resolve([]),
    ctx.isStaff ? supabase.from("classes").select("id, name").eq("academy_id", academy.id).eq("active", true).order("name") : Promise.resolve({ data: [] }),
  ]);

  const ids = (sessions ?? []).map((s) => s.id);
  const { data: att } = ctx.isStaff && ids.length
    ? await supabase.from("attendances").select("session_id").in("session_id", ids).in("status", ["present", "pending"])
    : { data: [] as { session_id: string }[] };
  const present = new Map<string, number>();
  for (const a of att ?? []) present.set(a.session_id, (present.get(a.session_id) ?? 0) + 1);
  const staffName = new Map(staff.map((s) => [s.user_id, s.name]));

  const byDay = new Map<string, NonNullable<typeof sessions>>();
  for (const s of sessions ?? []) {
    const day = zonedParts(s.starts_at, tz).date;
    byDay.set(day, [...(byDay.get(day) ?? []), s]);
  }
  const days = Array.from({ length: Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) }, (_, i) => addDays(from, i));
  const base = `/a/${slug}/schedule`;
  const prev = view === "month" ? addDays(`${anchor.slice(0, 7)}-01`, -1) : addDays(from, -7);
  const next = view === "month" ? addDays(to, 1) : addDays(from, 7);
  const loc = { locale: academy.locale, timezone: tz };
  const sessionHref = (id: string) => (ctx.isStaff ? `/a/${slug}/sessions/${id}` : undefined);

  return (
    <div className="animate-rise">
      {ctx.isStaff && <SectionTabs tabs={sectionTabs(ctx, "classes")} active={base} />}
      <PageHeader
        title={ctx.isStaff ? "Agenda" : "Horários"}
        description={
          view === "month"
            ? formatCalendarDate(`${anchor.slice(0, 7)}-01`, academy.locale, { month: "long", year: "numeric" })
            : `${formatCalendarDate(from, academy.locale, { day: "numeric", month: "short" })} – ${formatCalendarDate(addDays(from, 6), academy.locale, { day: "numeric", month: "short", year: "numeric" })}`
        }
        actions={
          <div className="flex items-center gap-1.5">
            <div className="mr-2 flex rounded-xl border border-line p-0.5">
              {(["week", "month"] as const).map((v) => (
                <Link key={v} href={`${base}?view=${v}&week=${anchor}`} className={cn("rounded-lg px-3 py-1.5 text-sm", view === v ? "bg-primary text-white" : "text-muted hover:text-fg")}>
                  {v === "week" ? "Semana" : "Mês"}
                </Link>
              ))}
            </div>
            <Link href={`${base}?view=${view}&week=${prev}`} className={buttonClass("secondary", "sm")} aria-label="Anterior"><ChevronLeft className="size-4" /></Link>
            <Link href={`${base}?view=${view}&week=${today}`} className={buttonClass("secondary", "sm")}>Hoje</Link>
            <Link href={`${base}?view=${view}&week=${next}`} className={buttonClass("secondary", "sm")} aria-label="Próximo"><ChevronRight className="size-4" /></Link>
          </div>
        }
      />

      {view === "week" ? (
        <div className="grid gap-3 md:grid-cols-7">
          {days.map((day) => {
            const list = byDay.get(day) ?? [];
            const isToday = day === today;
            return (
              <div key={day} className={cn("min-h-28 rounded-2xl border p-2", isToday ? "border-primary/50 bg-primary/5" : "border-line bg-surface")}>
                <div className="mb-2 flex items-baseline justify-between px-1">
                  <span className="text-xs font-medium text-muted uppercase">{formatCalendarDate(day, academy.locale, { weekday: "short" })}</span>
                  <span className={cn("font-display text-xl font-bold", isToday && "text-primary")}>{Number(day.slice(8))}</span>
                </div>
                <div className="space-y-1.5">
                  {list.length === 0 && <p className="px-1 text-xs text-subtle">—</p>}
                  {list.map((s) => {
                    const href = sessionHref(s.id);
                    const body = (
                      <div
                        className={cn("rounded-xl border-l-4 bg-surface-2/80 px-2 py-1.5 text-xs transition", href && "hover:bg-surface-2", s.status === "cancelled" && "opacity-50 line-through")}
                        style={{ borderLeftColor: s.class?.color ?? "var(--academy-primary)" }}
                      >
                        <div className="font-medium text-fg">{s.title ?? s.class?.name}</div>
                        <div className="text-muted tabular-nums">{formatTime(s.starts_at, loc)}–{formatTime(s.ends_at, loc)}</div>
                        {ctx.isStaff && s.status !== "cancelled" && (
                          <div className="text-subtle">
                            {present.get(s.id) ?? 0}{s.class?.capacity ? `/${s.class.capacity}` : ""} · {s.instructor_user_id ? staffName.get(s.instructor_user_id)?.split(" ")[0] ?? "" : "—"}
                          </div>
                        )}
                      </div>
                    );
                    return href ? <Link key={s.id} href={href} className="block">{body}</Link> : <div key={s.id}>{body}</div>;
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <div className="grid grid-cols-7 border-b border-line text-center text-xs font-medium text-muted uppercase">
            {days.slice(0, 7).map((d) => <div key={d} className="py-2">{formatCalendarDate(d, academy.locale, { weekday: "short" })}</div>)}
          </div>
          <div className="grid grid-cols-7">
            {days.map((day) => {
              const list = byDay.get(day) ?? [];
              const inMonth = day.slice(0, 7) === anchor.slice(0, 7);
              return (
                <Link key={day} href={`${base}?view=week&week=${day}`} className={cn("min-h-24 border-r border-b border-line p-1.5 text-left hover:bg-surface-2/60 [&:nth-child(7n)]:border-r-0", !inMonth && "bg-surface-2/40 text-subtle")}>
                  <div className={cn("text-sm font-semibold", day === today && "text-primary")}>{Number(day.slice(8))}</div>
                  <div className="mt-1 space-y-0.5">
                    {list.slice(0, 3).map((s) => (
                      <div key={s.id} className={cn("flex items-center gap-1 truncate text-[11px]", s.status === "cancelled" && "line-through opacity-50")}>
                        <span className="size-1.5 shrink-0 rounded-full" style={{ background: s.class?.color }} />
                        <span className="tabular-nums">{formatTime(s.starts_at, loc)}</span>
                        <span className="truncate">{s.title ?? s.class?.name}</span>
                      </div>
                    ))}
                    {list.length > 3 && <div className="text-[11px] text-muted">+{list.length - 3}</div>}
                  </div>
                </Link>
              );
            })}
          </div>
        </Card>
      )}

      {ctx.isStaff && (classes ?? []).length > 0 && (
        <Card className="mt-6 max-w-2xl">
          <CardHeader title="Aula especial" description="Aula avulsa fora dos horários recorrentes (treino aberto, reposição, convidado)." />
          <CardBody>
            <ActionForm action={createSpecialSession.bind(null, slug)} submitLabel="Criar aula" submitSize="sm">
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Turma" name="class_id">
                    <Select id="class_id" name="class_id" required>
                      {classes!.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </Select>
                  </Field>
                  <Field label="Título (opcional)" name="title"><Input id="title" name="title" placeholder="Ex.: Open mat de sábado" /></Field>
                  <Field label="Data" name="date"><Input id="date" name="date" type="date" defaultValue={today} required /></Field>
                  <div className="grid grid-cols-2 gap-2">
                    <Field label="Início" name="start"><Input id="start" name="start" type="time" defaultValue="10:00" required /></Field>
                    <Field label="Término" name="end"><Input id="end" name="end" type="time" defaultValue="11:30" required /></Field>
                  </div>
                </div>
              </>
            </ActionForm>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
