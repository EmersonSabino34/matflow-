import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Award, Cake, CalendarDays, CheckCircle2, ClipboardCheck, Megaphone, QrCode, Rocket, Ticket, TrendingUp, UserMinus, UserPlus, Users } from "lucide-react";
import { getAcademyContext, type AcademyContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { ensureUpcomingSessions, localRangeToUtc } from "@/lib/domain/sessions";
import { addDays, formatCalendarDate, formatDateTime, formatTime, todayIn } from "@/lib/format";
import { signPaths, BUCKETS } from "@/lib/storage";
import { Avatar, Badge, Card, CardBody, CardHeader, EmptyState, PageHeader, Stat } from "@/components/ui/primitives";
import { ButtonLink } from "@/components/ui/button";
import { DailyBars } from "@/components/charts/daily-bars";
import { ActionForm } from "@/components/action-form";
import { nowMs } from "@/lib/time";
import { cn, plural } from "@/lib/utils";
import { getSetupSteps, type SetupStep } from "@/lib/domain/setup";
import { checkinFromApp } from "./portal-actions";

export const metadata: Metadata = { title: "Início" };

interface DashboardData {
  students_active: number;
  students_trial: number;
  students_new_30d: number;
  sessions_today: number;
  checkins_today: number;
  checkins_7d: number;
  checkins_prev_7d: number;
  pending_confirmations: number;
  upcoming_events: number;
  promotions_30d: number;
  inactive_14d: number;
  top_classes_30d: Array<{ id: string; name: string; color: string; checkins: number; avg_per_session: number | null }>;
  checkins_by_day_30d: Array<{ day: string; checkins: number }>;
}

export default async function DashboardPage({ params }: PageProps<"/a/[slug]">) {
  const { slug } = await params;
  const ctx = await getAcademyContext(slug);
  return ctx.isStaff ? <StaffDashboard ctx={ctx} /> : <FamilyHome ctx={ctx} />;
}

async function StaffDashboard({ ctx }: { ctx: AcademyContext }) {
  const supabase = await createClient();
  const { academy } = ctx;
  const loc = { locale: academy.locale, timezone: academy.timezone };
  const base = `/a/${academy.slug}`;
  const has = (f: string) => ctx.features.has(f);
  if (has("classes")) await ensureUpcomingSessions(supabase, academy.id, academy.timezone);

  const today = todayIn(academy.timezone);
  const range = localRangeToUtc(today, addDays(today, 1), academy.timezone);

  const [{ data: dash }, { data: sessions }, { data: birthdays }, { data: events }, { data: profile }, { data: readiness }, steps] = await Promise.all([
    supabase.rpc("academy_dashboard", { p_academy: academy.id }),
    supabase
      .from("class_sessions")
      .select("id, starts_at, ends_at, status, title, class:classes(name, color, capacity)")
      .eq("academy_id", academy.id)
      .gte("starts_at", range.from)
      .lt("starts_at", range.to)
      .order("starts_at"),
    supabase.rpc("academy_birthdays", { p_academy: academy.id, p_days: 7 }),
    supabase
      .from("events")
      .select("id, title, starts_at, type")
      .eq("academy_id", academy.id)
      .is("cancelled_at", null)
      .gte("starts_at", new Date().toISOString())
      .order("starts_at")
      .limit(4),
    supabase.from("profiles").select("full_name, display_name").eq("id", ctx.user.id).maybeSingle(),
    has("graduation") ? supabase.rpc("graduation_readiness", { p_academy: academy.id }) : Promise.resolve({ data: [] }),
    ctx.isManager ? getSetupSteps(supabase, ctx) : Promise.resolve([] as SetupStep[]),
  ]);

  const d = (dash ?? {}) as unknown as DashboardData;
  const sessionIds = (sessions ?? []).map((s) => s.id);
  const { data: counts } = sessionIds.length
    ? await supabase.from("attendances").select("session_id").in("session_id", sessionIds).in("status", ["present", "pending"])
    : { data: [] as { session_id: string }[] };
  const perSession = new Map<string, number>();
  for (const c of counts ?? []) perSession.set(c.session_id, (perSession.get(c.session_id) ?? 0) + 1);

  const photos = await signPaths(supabase, BUCKETS.studentPhotos, (birthdays ?? []).map((b) => b.photo_path));

  // 30-day series with zero-filled days (real data only).
  const byDay = new Map((d.checkins_by_day_30d ?? []).map((p) => [p.day, Number(p.checkins)]));
  const series = Array.from({ length: 30 }, (_, i) => {
    const day = addDays(today, i - 29);
    return { day, value: byDay.get(day) ?? 0 };
  });
  const trend =
    d.checkins_prev_7d > 0
      ? { value: `${d.checkins_7d >= d.checkins_prev_7d ? "+" : ""}${Math.round(((d.checkins_7d - d.checkins_prev_7d) / d.checkins_prev_7d) * 100)}%`, positive: d.checkins_7d >= d.checkins_prev_7d }
      : null;

  // The class whose roll call makes sense right now: in progress or the next one today.
  const now = nowMs();
  const open = (sessions ?? []).filter((s) => s.status !== "cancelled");
  const callSession = open.find((s) => new Date(s.ends_at).getTime() + 60 * 60_000 >= now) ?? open.at(-1);

  const firstName = (profile?.display_name || profile?.full_name || "").split(" ")[0];
  const setupDone = steps.filter((s) => s.done).length;
  const nextStep = steps.find((s) => !s.done);
  const ready = (readiness ?? []).filter(
    (r) => (r.min_months !== null || r.min_classes !== null) && (r.min_months === null || r.months_in_rank >= r.min_months) && (r.min_classes === null || r.classes_since >= r.min_classes),
  ).length;
  const birthdaysToday = (birthdays ?? []).filter((b) => b.days_until === 0);

  const quick = [
    ...(has("classes")
      ? [{
          href: callSession ? `${base}/sessions/${callSession.id}` : `${base}/schedule`,
          icon: ClipboardCheck,
          label: "Fazer chamada",
          hint: callSession ? `${callSession.title ?? callSession.class?.name} · ${formatTime(callSession.starts_at, loc)}` : "Nenhuma aula hoje",
        }]
      : []),
    { href: `${base}/students/new`, icon: UserPlus, label: "Cadastrar aluno", hint: "Adulto ou criança" },
    ...(has("graduation") ? [{ href: `${base}/graduation`, icon: Award, label: "Registrar graduação", hint: "Faixa ou grau" }] : []),
    ...(has("community") ? [{ href: `${base}/community`, icon: Megaphone, label: "Publicar aviso", hint: "No mural da academia" }] : []),
    ...(has("events") ? [{ href: `${base}/events`, icon: Ticket, label: "Criar evento", hint: "Seminário, competição…" }] : []),
  ];

  const attention = [
    ...(d.pending_confirmations > 0
      ? [{
          key: "pending", icon: QrCode, tone: "text-warning",
          text: <><strong>{d.pending_confirmations}</strong> {d.pending_confirmations === 1 ? "check-in aguardando" : "check-ins aguardando"} sua confirmação</>,
          href: `${base}/schedule`, cta: "Revisar",
        }]
      : []),
    ...(d.inactive_14d > 0
      ? [{
          key: "inactive", icon: UserMinus, tone: "text-danger",
          text: <><strong>{plural(d.inactive_14d, "aluno", "alunos")}</strong> sem treinar há mais de 14 dias</>,
          href: `${base}/students?filter=inactive14`, cta: "Ver quem",
        }]
      : []),
    ...(ready > 0
      ? [{
          key: "ready", icon: Award, tone: "text-primary",
          text: <><strong>{plural(ready, "aluno", "alunos")}</strong> já {ready === 1 ? "cumpre" : "cumprem"} os requisitos de graduação</>,
          href: `${base}/graduation`, cta: "Avaliar",
        }]
      : []),
    ...(birthdaysToday.length > 0
      ? [{
          key: "bday", icon: Cake, tone: "text-gold-500",
          text: <>Hoje é aniversário de <strong>{birthdaysToday.map((b) => b.display_name ?? b.full_name).join(", ")}</strong></>,
          href: has("community") ? `${base}/community` : `${base}/birthdays`, cta: has("community") ? "Parabenizar" : "Ver",
        }]
      : []),
  ];

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        eyebrow={formatCalendarDate(today, academy.locale, { weekday: "long", day: "numeric", month: "long" })}
        title={firstName ? `Olá, ${firstName}` : academy.name}
        description="O que você precisa para o dia, em um só lugar."
      />

      {nextStep && (
        <Card className="flex flex-col gap-4 border-primary/30 bg-primary/5 p-5 sm:flex-row sm:items-center">
          <Rocket className="size-6 shrink-0 text-primary" />
          <div className="min-w-0 flex-1">
            <div className="font-semibold">Deixe sua academia pronta: {setupDone} de {steps.length} passos</div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-primary" style={{ width: `${(setupDone / steps.length) * 100}%` }} />
            </div>
            <div className="mt-2 text-sm text-muted">Próximo passo: <strong className="text-fg">{nextStep.title}</strong> — {nextStep.text}</div>
          </div>
          <div className="flex shrink-0 gap-2">
            <ButtonLink href={`${base}/setup`} variant="ghost" size="sm">Ver todos</ButtonLink>
            <ButtonLink href={nextStep.href} size="sm">Fazer agora <ArrowRight className="size-4" /></ButtonLink>
          </div>
        </Card>
      )}

      <section aria-label="Ações rápidas" className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {quick.map((q, i) => (
          <Link
            key={q.label}
            href={q.href}
            className={cn(
              "group flex flex-col gap-3 rounded-[var(--radius-card)] border p-4 shadow-card transition hover:-translate-y-0.5",
              i === 0 ? "border-primary bg-primary text-white hover:brightness-110" : "border-line bg-surface hover:border-primary/40",
            )}
          >
            <span className={cn("flex size-10 items-center justify-center rounded-xl", i === 0 ? "bg-white/15" : "bg-primary/10 text-primary")}>
              <q.icon className="size-5" />
            </span>
            <span className="min-w-0">
              <span className="block font-semibold">{q.label}</span>
              <span className={cn("block truncate text-xs", i === 0 ? "text-white/80" : "text-muted")}>{q.hint}</span>
            </span>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Aulas de hoje" action={has("classes") && <Link href={`${base}/schedule`} className="text-sm text-primary">Agenda da semana →</Link>} />
          {(sessions ?? []).length === 0 ? (
            <EmptyState
              icon={<CalendarDays className="size-5" />}
              title="Nenhuma aula hoje"
              description={has("classes") ? "As aulas aparecem aqui a partir dos horários das turmas." : undefined}
              action={ctx.isManager && has("classes") && <ButtonLink href={`${base}/classes`} size="sm" variant="secondary">Criar turma</ButtonLink>}
            />
          ) : (
            <ul className="divide-y divide-line">
              {sessions!.map((s) => (
                <li key={s.id} className="flex items-center gap-3 px-5 py-3">
                  <span className="h-10 w-1 rounded-full" style={{ background: s.class?.color ?? "var(--academy-primary)" }} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{s.title ?? s.class?.name}</div>
                    <div className="text-sm text-muted">
                      {formatTime(s.starts_at, loc)} – {formatTime(s.ends_at, loc)}
                      {s.status !== "cancelled" && ` · ${perSession.get(s.id) ?? 0}${s.class?.capacity ? `/${s.class.capacity}` : ""} presentes`}
                    </div>
                  </div>
                  {s.status === "cancelled" ? (
                    <Badge tone="danger">Cancelada</Badge>
                  ) : s.status === "completed" ? (
                    <ButtonLink href={`${base}/sessions/${s.id}`} size="sm" variant="ghost">Concluída · ver</ButtonLink>
                  ) : (
                    <ButtonLink href={`${base}/sessions/${s.id}`} size="sm" variant={s.id === callSession?.id ? "primary" : "secondary"}>
                      <ClipboardCheck className="size-4" /> Chamada
                    </ButtonLink>
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="h-fit">
          <CardHeader title="Precisa da sua atenção" />
          {attention.length === 0 ? (
            <div className="flex items-center gap-3 px-5 py-6 text-sm text-muted">
              <CheckCircle2 className="size-5 text-success" /> Tudo em dia. Nada pendente agora.
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {attention.map((a) => (
                <li key={a.key} className="flex items-center gap-3 px-5 py-3.5">
                  <a.icon className={cn("size-5 shrink-0", a.tone)} />
                  <div className="min-w-0 flex-1 text-sm">{a.text}</div>
                  <ButtonLink href={a.href} size="sm" variant="secondary">{a.cta}</ButtonLink>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <section aria-label="Números da academia" className="space-y-3">
        <h2 className="text-sm font-semibold text-muted">Números da academia</h2>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          <Stat label="Alunos ativos" value={d.students_active ?? 0} icon={<Users className="size-4" />} hint={`${d.students_trial ?? 0} em aula experimental`} />
          <Stat label="Novos alunos" value={d.students_new_30d ?? 0} icon={<UserPlus className="size-4" />} hint="nos últimos 30 dias" />
          <Stat label="Presenças na semana" value={d.checkins_7d ?? 0} icon={<TrendingUp className="size-4" />} trend={trend} hint="comparado à semana anterior" />
          <Stat label="Graduações" value={d.promotions_30d ?? 0} icon={<Award className="size-4" />} hint="nos últimos 30 dias" />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Presenças por dia" description="Últimos 30 dias · somente presenças confirmadas" />
          <CardBody>
            {series.some((p) => p.value > 0) ? (
              <DailyBars points={series} locale={academy.locale} label="presenças" />
            ) : (
              <EmptyState title="Ainda sem presenças registradas" description="As presenças aparecem aqui assim que os alunos fizerem check-in ou o professor fizer a chamada." />
            )}
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Turmas mais cheias" description="Presenças nos últimos 30 dias" />
          {(d.top_classes_30d ?? []).length === 0 ? (
            <EmptyState title="Sem dados ainda" />
          ) : (
            <ul className="divide-y divide-line">
              {d.top_classes_30d.map((c) => (
                <li key={c.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <span className="size-2.5 shrink-0 rounded-full" style={{ background: c.color }} />
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                  <span className="text-muted tabular-nums">{c.checkins} presenças{c.avg_per_session !== null ? ` · ${c.avg_per_session}/aula` : ""}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Aniversários da semana" action={has("birthdays") && <Link href={`${base}/birthdays`} className="text-sm text-primary">Todos →</Link>} />
          {(birthdays ?? []).length === 0 ? (
            <EmptyState title="Sem aniversários nos próximos 7 dias" />
          ) : (
            <ul className="divide-y divide-line">
              {birthdays!.slice(0, 5).map((b) => (
                <li key={b.student_id} className="flex items-center gap-3 px-5 py-3">
                  <Avatar name={b.full_name} src={b.photo_path ? photos.get(b.photo_path) : null} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{b.display_name ?? b.full_name}</div>
                    <div className="text-xs text-muted">
                      {formatCalendarDate(b.next_birthday, academy.locale, { day: "numeric", month: "long" })}
                      {b.turning ? ` · ${b.turning} anos` : ""}
                    </div>
                  </div>
                  {b.days_until === 0 && <Badge tone="gold">Hoje 🎉</Badge>}
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader title="Próximos eventos" action={has("events") && <Link href={`${base}/events`} className="text-sm text-primary">Eventos →</Link>} />
          {(events ?? []).length === 0 ? (
            <EmptyState title="Nenhum evento agendado" action={has("events") && <ButtonLink href={`${base}/events`} size="sm" variant="secondary">Criar evento</ButtonLink>} />
          ) : (
            <ul className="divide-y divide-line">
              {events!.map((e) => (
                <li key={e.id}>
                  <Link href={`${base}/events/${e.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-surface-2/60">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{e.title}</div>
                      <div className="text-xs text-muted">{formatDateTime(e.starts_at, loc)}</div>
                    </div>
                    <ArrowRight className="size-4 text-subtle" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

async function FamilyHome({ ctx }: { ctx: AcademyContext }) {
  const supabase = await createClient();
  const { academy } = ctx;
  const loc = { locale: academy.locale, timezone: academy.timezone };
  const base = `/a/${academy.slug}`;
  const today = todayIn(academy.timezone);
  const range = localRangeToUtc(today, addDays(today, 1), academy.timezone);

  const [{ data: students }, { data: sessions }, { data: events }, { data: birthdays }] = await Promise.all([
    supabase.from("students").select("id, full_name, display_name, photo_path").eq("academy_id", academy.id).order("full_name"),
    supabase
      .from("class_sessions")
      .select("id, starts_at, ends_at, status, title, class:classes(name, color)")
      .eq("academy_id", academy.id)
      .gte("starts_at", range.from)
      .lt("starts_at", range.to)
      .neq("status", "cancelled")
      .order("starts_at"),
    supabase.from("events").select("id, title, starts_at").eq("academy_id", academy.id).is("cancelled_at", null).gte("starts_at", new Date().toISOString()).order("starts_at").limit(3),
    supabase.rpc("academy_birthdays", { p_academy: academy.id, p_days: 0 }),
  ]);
  const photos = await signPaths(supabase, BUCKETS.studentPhotos, (students ?? []).map((s) => s.photo_path));
  const stats = await Promise.all((students ?? []).map((s) => supabase.rpc("student_stats", { p_student: s.id })));

  // Optional in-app check-in (academy setting); the database re-validates everything.
  const settings = (academy.settings ?? {}) as Record<string, unknown>;
  const appCheckin = settings.app_checkin_enabled === true;
  const before = Number(settings.checkin_minutes_before ?? 30) * 60_000;
  const after = Number(settings.checkin_minutes_after ?? 15) * 60_000;
  const now = nowMs();
  const isOpen = (s: { starts_at: string; ends_at: string }) =>
    now >= new Date(s.starts_at).getTime() - before && now <= new Date(s.ends_at).getTime() + after;

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader eyebrow={formatCalendarDate(today, academy.locale, { weekday: "long", day: "numeric", month: "long" })} title={academy.name} description={academy.welcome_message ?? "Seu espaço na academia: horários, passaporte, eventos e comunidade."} />

      {(birthdays ?? []).length > 0 && (
        <Card className="border-gold-400/40 bg-gold-400/8 p-4 text-sm">
          🎂 Hoje é aniversário de <strong>{birthdays!.map((b) => b.display_name ?? b.full_name).join(", ")}</strong>. Deixe uma mensagem no mural!
        </Card>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {(students ?? []).length === 0 ? (
          <Card className="p-5 text-sm text-muted sm:col-span-2">
            Sua conta ainda não está ligada a um perfil de aluno. Peça à academia para enviar o convite vinculado ao perfil.
          </Card>
        ) : (
          students!.map((s, i) => {
            const st = (stats[i].data ?? {}) as { classes_this_month?: number; total_classes?: number; current_week_streak?: number };
            return (
              <Link key={s.id} href={`${base}/me?student=${s.id}`}>
                <Card className="flex items-center gap-4 p-5 transition hover:border-primary/40">
                  <Avatar name={s.full_name} src={s.photo_path ? photos.get(s.photo_path) : null} size={52} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{s.display_name ?? s.full_name}</div>
                    <div className="text-sm text-muted">
                      {plural(st.classes_this_month ?? 0, "aula", "aulas")} este mês · {st.total_classes ?? 0} no total
                      {st.current_week_streak ? ` · 🔥 ${plural(st.current_week_streak, "semana seguida", "semanas seguidas")}` : ""}
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-subtle" />
                </Card>
              </Link>
            );
          })
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="Aulas de hoje"
            description={appCheckin ? "Faça check-in aqui quando a aula estiver aberta, ou escaneie o QR Code da academia." : "Para registrar presença, escaneie o QR Code exibido na academia."}
          />
          {(sessions ?? []).length === 0 ? (
            <EmptyState title="Nenhuma aula hoje" />
          ) : (
            <ul className="divide-y divide-line">
              {sessions!.map((s) => (
                <li key={s.id} className="flex flex-wrap items-center gap-3 px-5 py-3">
                  <span className="h-8 w-1 rounded-full" style={{ background: s.class?.color ?? "var(--academy-primary)" }} />
                  <div className="flex-1">
                    <div className="text-sm font-medium">{s.title ?? s.class?.name}</div>
                    <div className="text-xs text-muted">{formatTime(s.starts_at, loc)} – {formatTime(s.ends_at, loc)}</div>
                  </div>
                  {appCheckin && isOpen(s) && (students ?? []).map((st) => (
                    <ActionForm
                      key={st.id}
                      action={checkinFromApp.bind(null, academy.slug)}
                      hidden={{ session_id: s.id, student_id: st.id }}
                      submitLabel={(students ?? []).length > 1 ? `Check-in · ${(st.display_name ?? st.full_name).split(" ")[0]}` : "Fazer check-in"}
                      submitSize="sm"
                      inline
                    />
                  ))}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title="Próximos eventos" action={<Link href={`${base}/events`} className="text-sm text-primary">Ver todos →</Link>} />
          {(events ?? []).length === 0 ? (
            <EmptyState title="Nenhum evento agendado" />
          ) : (
            <ul className="divide-y divide-line">
              {events!.map((e) => (
                <li key={e.id}>
                  <Link href={`${base}/events/${e.id}`} className="flex items-center justify-between px-5 py-3 hover:bg-surface-2/60">
                    <span className="text-sm font-medium">{e.title}</span>
                    <span className="text-xs text-muted">{formatDateTime(e.starts_at, loc)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
