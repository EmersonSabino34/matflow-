import { CalendarCheck2, Clock4, Flame, Medal, Target, Trophy } from "lucide-react";
import type { PassportData } from "@/lib/domain/passport";
import { ageOn, formatCalendarDate, formatDateTime, todayIn } from "@/lib/format";
import { Avatar, Badge, Card, CardHeader, EmptyState } from "@/components/ui/primitives";
import { Belt } from "@/components/belt";

const ATT_STATUS: Record<string, { label: string; tone: "success" | "danger" | "warning" | "neutral" | "primary" }> = {
  present: { label: "Presente", tone: "success" },
  absent: { label: "Falta", tone: "danger" },
  excused: { label: "Justificada", tone: "warning" },
  cancelled: { label: "Aula cancelada", tone: "neutral" },
  pending: { label: "Aguardando confirmação", tone: "primary" },
};

const METHOD: Record<string, string> = {
  qr_academy: "QR da academia",
  qr_session: "QR da aula",
  app: "Aplicativo",
  instructor: "Professor",
  manual: "Registro manual",
};

interface AcademyLite {
  name: string;
  locale: string;
  timezone: string;
}

/** MATFLOW Passport: identity, current ranks and real training statistics. */
export function PassportHeader({ data, academy }: { data: PassportData; academy: AcademyLite }) {
  const { student, stats, currentRanks } = data;
  const today = todayIn(academy.timezone);
  const age = student.birth_date ? ageOn(student.birth_date, today) : null;

  return (
    <Card className="relative overflow-hidden">
      <div
        className="h-24 px-5 pt-4 text-xs font-medium tracking-[0.2em] text-white/80 uppercase sm:px-6"
        style={{ background: "linear-gradient(120deg, var(--academy-primary), color-mix(in oklab, var(--academy-primary) 45%, #08090d))" }}
      >
        MATFLOW Passport · {academy.name}
      </div>
      <div className="relative px-5 pb-5 sm:px-6">
        <div className="-mt-12 flex flex-col gap-3">
          <Avatar name={student.full_name} src={data.photoUrl} size={96} className="ring-4 ring-surface" />
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-3xl font-bold tracking-wide sm:text-4xl">{student.display_name ?? student.full_name}</h1>
            <p className="text-sm text-muted">
              {student.display_name && `${student.full_name} · `}
              {age !== null && `${age} anos · `}
              Desde {formatCalendarDate(student.enrolled_at, academy.locale, { month: "long", year: "numeric" })}
            </p>
          </div>
        </div>

        {currentRanks.length > 0 && (
          <div className="mt-5 flex flex-wrap gap-3">
            {currentRanks.map((p) => (
              <div key={p.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2/60 px-3 py-2">
                {p.rank && <Belt rank={p.rank} degree={p.degree} maxDegrees={p.rank.max_degrees} />}
                <div className="text-sm">
                  <div className="font-medium">{p.rank?.name}{p.degree ? ` · ${p.degree}º grau` : ""}</div>
                  <div className="text-xs text-muted">{p.modality?.name} · desde {formatCalendarDate(p.promoted_at, academy.locale, { month: "short", year: "numeric" })}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {stats && (
        <div className="grid grid-cols-2 border-t border-line sm:grid-cols-4">
          <StatCell icon={<CalendarCheck2 className="size-4" />} label="Total de aulas" value={stats.total_classes} />
          <StatCell icon={<Target className="size-4" />} label="Aulas no mês" value={stats.classes_this_month} sub={`${stats.classes_this_year} no ano`} />
          <StatCell icon={<Flame className="size-4" />} label="Sequência (semanas)" value={stats.current_week_streak} sub={`Recorde: ${stats.longest_week_streak}`} />
          <StatCell icon={<Clock4 className="size-4" />} label="Horas de treino" value={stats.training_hours} sub={stats.attendance_rate_90d !== null ? `Frequência 90 dias: ${stats.attendance_rate_90d}%` : "Frequência: sem dados"} />
        </div>
      )}
    </Card>
  );
}

function StatCell({ icon, label, value, sub }: { icon: React.ReactNode; label: string; value: number | string; sub?: string }) {
  return (
    <div className="border-line p-4 not-last:border-r max-sm:nth-[2]:border-r-0 max-sm:nth-[-n+2]:border-b">
      <div className="flex items-center gap-1.5 text-xs text-muted">{icon}{label}</div>
      <div className="mt-1 font-display text-3xl font-bold tracking-wide tabular-nums">{value}</div>
      {sub && <div className="text-xs text-subtle">{sub}</div>}
    </div>
  );
}

export function GraduationTimeline({ data, locale }: { data: PassportData; locale: string }) {
  return (
    <Card>
      <CardHeader title="Histórico de graduações" description="Registradas pelo professor responsável." />
      {data.promotions.length === 0 ? (
        <EmptyState icon={<Medal className="size-5" />} title="Nenhuma graduação registrada" />
      ) : (
        <ol className="relative space-y-0 px-5 py-4">
          {data.promotions.map((p, i) => (
            <li key={p.id} className="relative flex gap-4 pb-5 last:pb-0">
              {i < data.promotions.length - 1 && <span className="absolute top-5 left-[7px] h-full w-px bg-line" aria-hidden />}
              <span className="relative mt-1.5 size-[15px] shrink-0 rounded-full border-2 border-surface ring-2 ring-line" style={{ background: p.rank?.color_primary }} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  {p.rank && <Belt rank={p.rank} degree={p.degree} maxDegrees={p.rank.max_degrees} size="sm" />}
                  <span className="text-sm font-medium">{p.rank?.name}{p.degree ? ` · ${p.degree}º grau` : ""}</span>
                  {p.is_initial && <Badge>Registro inicial</Badge>}
                </div>
                <div className="mt-0.5 text-xs text-muted">
                  {p.modality?.name} · {formatCalendarDate(p.promoted_at, locale)}
                  {p.promoted_by && data.promoterNames.get(p.promoted_by) && ` · por ${data.promoterNames.get(p.promoted_by)!.name}`}
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function AttendanceHistory({ data, academy }: { data: PassportData; academy: AcademyLite }) {
  return (
    <Card>
      <CardHeader title="Presenças recentes" description="Últimos 20 registros" />
      {data.attendances.length === 0 ? (
        <EmptyState icon={<Trophy className="size-5" />} title="Nenhuma presença registrada ainda" />
      ) : (
        <ul className="divide-y divide-line">
          {data.attendances.map((a) => (
            <li key={a.id} className="flex items-center gap-3 px-5 py-2.5">
              <span className="h-7 w-1 rounded-full" style={{ background: a.session?.class?.color ?? "var(--academy-primary)" }} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{a.session?.title ?? a.session?.class?.name}</div>
                <div className="text-xs text-muted">
                  {a.session?.starts_at && formatDateTime(a.session.starts_at, academy)} · {METHOD[a.method]}
                  {a.justification && ` · ${a.justification}`}
                </div>
              </div>
              <Badge tone={ATT_STATUS[a.status].tone}>{ATT_STATUS[a.status].label}</Badge>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
