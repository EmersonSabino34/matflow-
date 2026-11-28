import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CalendarRange, Clock, MapPin } from "lucide-react";
import { getAcademyContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { EVENT_TYPE_LABEL } from "@/lib/domain/labels";
import { getMyStudents } from "@/lib/domain/academy-data";
import { formatDateTime, formatMoney } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/ui/dialog";
import { cancelRegistration, markAttended, register, setEventState } from "../actions";

export const metadata: Metadata = { title: "Evento" };

const REG: Record<string, { label: string; tone: "success" | "warning" | "neutral" | "primary" }> = {
  registered: { label: "Confirmado", tone: "success" },
  waitlisted: { label: "Lista de espera", tone: "warning" },
  cancelled: { label: "Cancelado", tone: "neutral" },
  attended: { label: "Participou", tone: "primary" },
};

export default async function EventPage({ params }: PageProps<"/a/[slug]/events/[eventId]">) {
  const { slug, eventId } = await params;
  const ctx = await getAcademyContext(slug);
  const supabase = await createClient();
  const { data: event } = await supabase.from("events").select("*").eq("id", eventId).eq("academy_id", ctx.academy.id).maybeSingle();
  if (!event) notFound();

  // Families only see their own registrations (RLS); staff see everyone.
  const [{ data: regs }, { data: mine }] = await Promise.all([
    supabase.from("event_registrations").select("id, status, created_at, student:students(id, full_name)").eq("event_id", eventId).order("created_at"),
    getMyStudents(supabase, ctx.user.id, ctx.academy.id).then((data) => ({ data })),
  ]);
  const loc = { locale: ctx.academy.locale, timezone: ctx.academy.timezone };
  const active = (regs ?? []).filter((r) => r.status !== "cancelled");
  const confirmed = active.filter((r) => r.status === "registered" || r.status === "attended");
  const waitlist = active.filter((r) => r.status === "waitlisted");
  const regByStudent = new Map((regs ?? []).map((r) => [r.student?.id, r]));
  const closed = Boolean(event.cancelled_at) || !event.registration_open || (event.registration_deadline !== null && new Date(event.registration_deadline) < new Date()) || new Date(event.ends_at ?? event.starts_at) < new Date();

  return (
    <div className="space-y-6 animate-rise">
      <Link href={`/a/${slug}/events`} className="text-sm text-muted hover:text-fg">← Eventos</Link>
      <PageHeader
        eyebrow={EVENT_TYPE_LABEL[event.type]}
        title={event.title}
        actions={
          ctx.isStaff && !event.cancelled_at && (
            <>
              <ActionForm action={setEventState.bind(null, slug, eventId)} hidden={{ op: event.registration_open ? "close" : "open" }} submitLabel={event.registration_open ? "Encerrar inscrições" : "Reabrir inscrições"} submitVariant="secondary" submitSize="sm" />
              <ConfirmAction action={setEventState.bind(null, slug, eventId)} fields={{ op: "cancel" }} trigger="Cancelar evento" title="Cancelar este evento?" description="O evento fica marcado como cancelado e as inscrições são encerradas." confirmLabel="Cancelar evento" />
            </>
          )
        }
      />
      {event.cancelled_at && <Card className="border-danger/30 p-4 text-sm text-danger">Este evento foi cancelado.</Card>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardBody className="space-y-3 text-sm">
            <p className="flex items-center gap-2"><CalendarRange className="size-4 text-subtle" /> {formatDateTime(event.starts_at, loc)}{event.ends_at && ` – ${formatDateTime(event.ends_at, loc)}`}</p>
            {event.location && <p className="flex items-center gap-2"><MapPin className="size-4 text-subtle" /> {event.location}</p>}
            {event.registration_deadline && <p className="flex items-center gap-2"><Clock className="size-4 text-subtle" /> Inscrições até {formatDateTime(event.registration_deadline, loc)}</p>}
            <p>
              <strong>{confirmed.length}</strong>{event.capacity ? ` de ${event.capacity}` : ""} vagas preenchidas
              {waitlist.length > 0 && ctx.isStaff && ` · ${waitlist.length} na lista de espera`}
              {event.price_cents ? ` · ${formatMoney(event.price_cents, ctx.academy.currency, ctx.academy.locale)}` : ""}
            </p>
            {event.description && <p className="border-t border-line pt-3 whitespace-pre-line text-fg">{event.description}</p>}
          </CardBody>
        </Card>

        <Card className="h-fit">
          <CardHeader title="Inscrição" />
          <CardBody className="space-y-3">
            {(mine ?? []).length === 0 && <p className="text-sm text-muted">{ctx.isStaff ? "Inscreva alunos pela lista abaixo." : "Sua conta não está ligada a um perfil de aluno."}</p>}
            {(mine ?? []).map((s) => {
              const r = regByStudent.get(s.id);
              const isActive = r && r.status !== "cancelled";
              return (
                <div key={s.id} className="flex items-center gap-3 rounded-xl border border-line p-3">
                  <div className="flex-1 text-sm font-medium">{s.full_name}</div>
                  {isActive && <Badge tone={REG[r.status].tone}>{REG[r.status].label}</Badge>}
                  {isActive ? (
                    r.status !== "attended" && <ActionForm action={cancelRegistration.bind(null, slug, eventId)} hidden={{ student_id: s.id }} submitLabel="Cancelar" submitVariant="ghost" submitSize="sm" inline />
                  ) : (
                    !closed && <ActionForm action={register.bind(null, slug, eventId)} hidden={{ student_id: s.id }} submitLabel="Inscrever" submitSize="sm" inline />
                  )}
                </div>
              );
            })}
            {closed && !event.cancelled_at && <p className="text-xs text-muted">Inscrições encerradas.</p>}
          </CardBody>
        </Card>
      </div>

      {ctx.isStaff && (
        <Card>
          <CardHeader title="Participantes" description="A lista de espera é promovida automaticamente quando uma vaga é liberada." />
          {active.length === 0 ? (
            <EmptyState title="Nenhuma inscrição" />
          ) : (
            <table className="mf-table">
              <thead><tr><th>Participante</th><th>Situação</th><th className="hidden sm:table-cell">Inscrito em</th><th className="text-right">Ações</th></tr></thead>
              <tbody>
                {active.map((r) => (
                  <tr key={r.id}>
                    <td><Link href={`/a/${slug}/students/${r.student?.id}`} className="hover:text-primary">{r.student?.full_name}</Link></td>
                    <td><Badge tone={REG[r.status].tone}>{REG[r.status].label}</Badge></td>
                    <td className="hidden text-muted sm:table-cell">{formatDateTime(r.created_at, loc)}</td>
                    <td className="text-right">
                      <div className="flex justify-end gap-1">
                        {(r.status === "registered" || r.status === "attended") && (
                          <ActionForm action={markAttended.bind(null, slug)} hidden={{ registration_id: r.id, attended: r.status === "attended" ? "false" : "true" }} submitLabel={r.status === "attended" ? "Desfazer presença" : "Marcar presença"} submitVariant="ghost" submitSize="sm" inline />
                        )}
                        {r.student && r.status !== "attended" && (
                          <ActionForm action={cancelRegistration.bind(null, slug, eventId)} hidden={{ student_id: r.student.id }} submitLabel="Remover" submitVariant="ghost" submitSize="sm" inline />
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {!closed && <StaffRegister slug={slug} eventId={eventId} academyId={ctx.academy.id} registered={new Set(active.map((r) => r.student?.id ?? ""))} />}
        </Card>
      )}
    </div>
  );
}

async function StaffRegister({ slug, eventId, academyId, registered }: { slug: string; eventId: string; academyId: string; registered: Set<string> }) {
  const supabase = await createClient();
  const { data: students } = await supabase.from("students").select("id, full_name").eq("academy_id", academyId).in("status", ["active", "trial"]).order("full_name");
  const options = (students ?? []).filter((s) => !registered.has(s.id));
  if (!options.length) return null;
  return (
    <CardBody className="border-t border-line">
      <ActionForm action={register.bind(null, slug, eventId)} submitLabel="Inscrever aluno" submitSize="sm" submitVariant="secondary" inline>
        <select name="student_id" required className="h-9 min-w-56 rounded-xl border border-line bg-surface px-3 text-sm">
          {options.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
        </select>
      </ActionForm>
    </CardBody>
  );
}
