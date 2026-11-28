import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CheckCheck, Lock, UsersRound, XCircle } from "lucide-react";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getStaff } from "@/lib/domain/academy-data";
import { formatCalendarDate, formatTime, zonedParts } from "@/lib/format";
import { BUCKETS, signPaths } from "@/lib/storage";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ConfirmAction } from "@/components/ui/dialog";
import { ActionForm } from "@/components/action-form";
import { Checkbox, Input, Select } from "@/components/ui/form";
import { RollCall } from "./roll-call";
import { RescheduleButton, SessionQrButton } from "./session-tools";
import { cancelSession, closeSession, confirmPending, markAllPresent, rescheduleSession, sessionCheckinToken, setAttendance } from "../actions";

export const metadata: Metadata = { title: "Chamada" };

export default async function SessionPage({ params }: PageProps<"/a/[slug]/sessions/[sessionId]">) {
  const { slug, sessionId } = await params;
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("class_sessions")
    .select("*, class:classes(id, name, color, capacity)")
    .eq("id", sessionId)
    .eq("academy_id", ctx.academy.id)
    .maybeSingle();
  if (!session) notFound();

  const [{ data: roster }, staff, { data: allStudents }] = await Promise.all([
    supabase.rpc("session_roster", { p_session: sessionId }),
    getStaff(supabase, ctx.academy.id),
    supabase.from("students").select("id, full_name").eq("academy_id", ctx.academy.id).in("status", ["active", "trial"]).order("full_name"),
  ]);
  const photos = await signPaths(supabase, BUCKETS.studentPhotos, (roster ?? []).map((r) => r.photo_path));
  const loc = { locale: ctx.academy.locale, timezone: ctx.academy.timezone };
  const local = zonedParts(session.starts_at, ctx.academy.timezone);
  const instructor = staff.find((s) => s.user_id === session.instructor_user_id)?.name;
  const rows = (roster ?? []).map((r) => ({
    student_id: r.student_id,
    name: r.display_name ?? r.full_name,
    photo: r.photo_path ? (photos.get(r.photo_path) ?? null) : null,
    enrolled: r.enrolled,
    status: r.status,
    method: r.method,
    checked_in_at: r.checked_in_at,
    justification: r.justification,
  }));
  const count = (s: string) => rows.filter((r) => r.status === s).length;
  const onRoster = new Set(rows.map((r) => r.student_id));
  const cancelled = session.status === "cancelled";
  const title = session.title ?? session.class?.name ?? "Aula";
  const unmarked = rows.filter((r) => (r.enrolled && !r.status) || r.status === "pending").length;

  return (
    <div className="space-y-6 animate-rise">
      <Link href={`/a/${slug}/schedule?week=${local.date}`} className="text-sm text-muted hover:text-fg">← Voltar para a agenda</Link>
      <PageHeader
        eyebrow={formatCalendarDate(local.date, ctx.academy.locale, { weekday: "long", day: "numeric", month: "long" })}
        title={title}
        description={
          <span className="flex flex-wrap items-center gap-2">
            {`${formatTime(session.starts_at, loc)} – ${formatTime(session.ends_at, loc)} · ${instructor ?? "Professor a definir"}${session.is_special ? " · Aula especial" : ""}`}
            {session.status === "completed" && <Badge tone="success">Chamada encerrada</Badge>}
          </span>
        }
        actions={
          !cancelled && (
            <>
              <SessionQrButton fetchUrl={sessionCheckinToken.bind(null, slug, sessionId)} title={`Check-in · ${title}`} />
              {session.status === "scheduled" && (
                <RescheduleButton
                  action={rescheduleSession.bind(null, slug, sessionId)}
                  defaults={{ date: local.date, start: local.time, end: zonedParts(session.ends_at, ctx.academy.timezone).time }}
                />
              )}
              <ConfirmAction
                action={cancelSession.bind(null, slug, sessionId)}
                fields={{}}
                trigger={<><XCircle className="size-4" /> Cancelar aula</>}
                title="Cancelar esta aula?"
                description="Ninguém recebe falta por uma aula cancelada. Os alunos matriculados serão notificados."
                confirmLabel="Cancelar aula"
              >
                <Input name="reason" placeholder="Motivo (opcional, enviado aos alunos)" maxLength={300} />
              </ConfirmAction>
            </>
          )
        }
      />

      {cancelled && (
        <Card className="flex items-center gap-2 border-danger/30 p-4 text-sm text-danger">
          <XCircle className="size-4" /> Aula cancelada{session.cancel_reason ? `: ${session.cancel_reason}` : "."} Presenças desta aula não contam como falta.
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader
            title="Chamada"
            description={
              <span className="flex flex-wrap gap-x-3 gap-y-1">
                <span><strong className="text-success">{count("present")}</strong> presentes{session.class?.capacity ? ` de ${session.class.capacity} vagas` : ""}</span>
                {count("pending") > 0 && <span><strong className="text-primary">{count("pending")}</strong> aguardando</span>}
                <span><strong className="text-danger">{count("absent")}</strong> faltas</span>
                {count("excused") > 0 && <span><strong className="text-warning">{count("excused")}</strong> justificadas</span>}
              </span>
            }
            action={
              !cancelled && (
                <div className="flex flex-wrap justify-end gap-2">
                  {count("pending") > 0 && (
                    <ConfirmAction
                      action={confirmPending.bind(null, slug, sessionId)}
                      fields={{}}
                      trigger={<><CheckCheck className="size-4" /> Confirmar {count("pending")} pendentes</>}
                      triggerVariant="secondary"
                      title="Confirmar todos os check-ins pendentes?"
                      variant="primary"
                    />
                  )}
                  {unmarked > 0 && (
                    <ConfirmAction
                      action={markAllPresent.bind(null, slug, sessionId)}
                      fields={{}}
                      trigger={<><UsersRound className="size-4" /> Marcar todos presentes</>}
                      triggerVariant="primary"
                      title={`Marcar presença para ${unmarked} ${unmarked === 1 ? "aluno" : "alunos"}?`}
                      description="Vale para os matriculados ainda sem registro e para check-ins pendentes. Faltas e justificativas já marcadas não mudam — e você pode corrigir qualquer aluno depois."
                      confirmLabel="Marcar presentes"
                      variant="primary"
                    />
                  )}
                </div>
              )
            }
          />
          {rows.length === 0 ? (
            <EmptyState title="Nenhum aluno matriculado ou com check-in" description="Matricule alunos na turma ou registre visitantes abaixo." />
          ) : (
            <RollCall rows={rows} action={setAttendance.bind(null, slug, sessionId)} disabled={cancelled} timeFormatter={loc} />
          )}
        </Card>

        <div className="space-y-6">
          {!cancelled && (
            <Card>
              <CardHeader title="Registrar visitante" description="Aluno não matriculado nesta turma." />
              <CardBody>
                <ActionForm action={setAttendance.bind(null, slug, sessionId)} submitLabel="Marcar presença" submitSize="sm" hidden={{ status: "present" }}>
                  <Select name="student_id" required defaultValue="">
                    <option value="" disabled>Selecione o aluno</option>
                    {(allStudents ?? []).filter((s) => !onRoster.has(s.id)).map((s) => (
                      <option key={s.id} value={s.id}>{s.full_name}</option>
                    ))}
                  </Select>
                </ActionForm>
              </CardBody>
            </Card>
          )}
          {!cancelled && (
            <Card>
              <CardHeader title={session.status === "completed" ? "Chamada encerrada" : "Encerrar chamada"} />
              <CardBody>
                {session.status === "completed" ? (
                  <p className="flex items-center gap-2 text-sm text-muted"><Lock className="size-4" /> Encerrada. Correções continuam possíveis e ficam no histórico.</p>
                ) : (
                  <ActionForm action={closeSession.bind(null, slug, sessionId)} submitLabel="Encerrar chamada" submitVariant="secondary" submitSize="sm">
                    <Checkbox name="mark_absent" defaultChecked label="Registrar falta para matriculados sem presença" hint="Faltas ficam visíveis apenas para a equipe, o aluno e seus responsáveis." />
                  </ActionForm>
                )}
              </CardBody>
            </Card>
          )}
          {session.rescheduled_from && (
            <p className="px-1 text-xs text-muted">Reagendada de {formatCalendarDate(zonedParts(session.rescheduled_from, ctx.academy.timezone).date, ctx.academy.locale)}.</p>
          )}
        </div>
      </div>
    </div>
  );
}
