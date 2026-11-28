import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Trash2, UserMinus } from "lucide-react";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getAcademyReference, getStaff } from "@/lib/domain/academy-data";
import { formatCalendarDate } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/ui/dialog";
import { ClassForm, SlotRow } from "../class-form";
import { WEEKDAY_OPTIONS } from "@/lib/domain/labels";
import { StudentPicker } from "./student-picker";
import { addSchedule, enrollStudents, removeSchedule, setClassActive, unenrollStudent, updateClass } from "../actions";

export const metadata: Metadata = { title: "Turma" };

export default async function ClassPage({ params }: PageProps<"/a/[slug]/classes/[classId]">) {
  const { slug, classId } = await params;
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const [{ data: cls }, ref, staff, { data: students }] = await Promise.all([
    supabase
      .from("classes")
      .select("*, schedules:class_schedules(id, weekday, start_time, end_time, valid_from), enrollments:class_enrollments(student_id, enrolled_at, ended_at)")
      .eq("id", classId)
      .eq("academy_id", ctx.academy.id)
      .maybeSingle(),
    getAcademyReference(supabase, ctx.academy.id),
    getStaff(supabase, ctx.academy.id),
    supabase.from("students").select("id, full_name, status").eq("academy_id", ctx.academy.id).in("status", ["active", "trial"]).order("full_name"),
  ]);
  if (!cls) notFound();

  const activeEnrollments = cls.enrollments.filter((e) => !e.ended_at);
  const enrolledIds = new Set(activeEnrollments.map((e) => e.student_id));
  const byId = new Map((students ?? []).map((s) => [s.id, s]));
  const dayLabel = new Map(WEEKDAY_OPTIONS.map((d) => [d.v, d.l]));
  const full = cls.capacity !== null && activeEnrollments.length >= cls.capacity;

  return (
    <div className="space-y-6 animate-rise">
      <Link href={`/a/${slug}/classes`} className="text-sm text-muted hover:text-fg">← Turmas</Link>
      <PageHeader
        eyebrow={<span className="inline-flex items-center gap-2"><span className="size-2.5 rounded-full" style={{ background: cls.color }} /> Turma</span>}
        title={cls.name}
        description={`${activeEnrollments.length}${cls.capacity ? ` de ${cls.capacity}` : ""} alunos matriculados`}
        actions={
          ctx.isManager && (
            <ConfirmAction
              action={setClassActive.bind(null, slug, classId)}
              fields={{ active: cls.active ? "false" : "true" }}
              trigger={cls.active ? "Desativar turma" : "Reativar turma"}
              title={cls.active ? "Desativar esta turma?" : "Reativar esta turma?"}
              description={cls.active ? "As aulas futuras serão canceladas. O histórico de presenças é mantido." : "A agenda volta a ser gerada a partir dos horários."}
              variant={cls.active ? "danger" : "primary"}
            />
          )
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Horários semanais" description="Alterar ou remover um horário atualiza as aulas futuras sem check-in." />
            {cls.schedules.length === 0 ? (
              <EmptyState title="Sem horários" description="Adicione um horário para gerar a agenda." />
            ) : (
              <ul className="divide-y divide-line">
                {cls.schedules
                  .sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.start_time.localeCompare(b.start_time))
                  .map((s) => (
                    <li key={s.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                      <span className="w-24 font-medium">{dayLabel.get(s.weekday)}</span>
                      <span className="flex-1 tabular-nums">{s.start_time.slice(0, 5)} – {s.end_time.slice(0, 5)}</span>
                      <span className="text-xs text-subtle">desde {formatCalendarDate(s.valid_from, ctx.academy.locale, { dateStyle: "short" })}</span>
                      {ctx.isManager && (
                        <ConfirmAction
                          action={removeSchedule.bind(null, slug)}
                          fields={{ schedule_id: s.id }}
                          trigger={<Trash2 className="size-3.5" />}
                          triggerVariant="ghost"
                          title="Remover este horário?"
                          description="Aulas futuras sem presenças deste horário serão removidas da agenda."
                          confirmLabel="Remover"
                        />
                      )}
                    </li>
                  ))}
              </ul>
            )}
            {ctx.isManager && (
              <CardBody className="border-t border-line">
                <ActionForm action={addSchedule.bind(null, slug, classId)} submitLabel="Adicionar horário" submitSize="sm" submitVariant="secondary">
                  <SlotRow weekday={1} start="19:00" end="20:30" />
                </ActionForm>
              </CardBody>
            )}
          </Card>

          <Card>
            <CardHeader title="Alunos matriculados" description={full ? "Turma lotada." : undefined} action={full && <Badge tone="warning">Lotada</Badge>} />
            {activeEnrollments.length === 0 ? (
              <EmptyState title="Nenhum aluno matriculado" />
            ) : (
              <ul className="divide-y divide-line">
                {activeEnrollments.map((e) => {
                  const st = byId.get(e.student_id);
                  return (
                    <li key={e.student_id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                      <Link href={`/a/${slug}/students/${e.student_id}`} className="flex-1 truncate hover:text-primary">{st?.full_name ?? "Aluno inativo"}</Link>
                      <span className="text-xs text-subtle">desde {formatCalendarDate(e.enrolled_at, ctx.academy.locale, { dateStyle: "short" })}</span>
                      <ConfirmAction
                        action={unenrollStudent.bind(null, slug, classId)}
                        fields={{ student_id: e.student_id }}
                        trigger={<UserMinus className="size-3.5" />}
                        triggerVariant="ghost"
                        title={`Remover ${st?.full_name ?? "aluno"} da turma?`}
                        description="O histórico de presenças continua no passaporte do aluno."
                        confirmLabel="Remover"
                      />
                    </li>
                  );
                })}
              </ul>
            )}
            <CardBody className="border-t border-line">
              <StudentPicker
                action={enrollStudents.bind(null, slug, classId)}
                students={(students ?? []).filter((s) => !enrolledIds.has(s.id)).map((s) => ({ id: s.id, name: s.full_name }))}
                capacityLeft={cls.capacity === null ? null : Math.max(0, cls.capacity - activeEnrollments.length)}
              />
            </CardBody>
          </Card>
        </div>

        {ctx.isManager && (
          <Card className="h-fit">
            <CardHeader title="Dados da turma" />
            <CardBody>
              <ClassForm
                action={updateClass.bind(null, slug, classId)}
                values={cls}
                modalities={ref.modalities}
                instructors={staff}
                units={ref.units}
                withSlots={false}
                submitLabel="Salvar alterações"
              />
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
