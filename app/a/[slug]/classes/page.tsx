import Link from "next/link";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import type { Metadata } from "next";
import { Layers } from "lucide-react";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getAcademyReference, getStaff } from "@/lib/domain/academy-data";
import { Badge, Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { FeatureGate } from "@/components/feature-gate";
import { ClassForm } from "./class-form";
import { WEEKDAY_OPTIONS } from "@/lib/domain/labels";
import { AGE_LABEL, LEVEL_LABEL } from "@/lib/domain/labels";
import { createClass } from "./actions";

export const metadata: Metadata = { title: "Turmas" };


export default async function ClassesPage({ params }: PageProps<"/a/[slug]/classes">) {
  const { slug } = await params;
  const ctx = await requireStaff(slug);
  if (!ctx.features.has("classes")) return <FeatureGate slug={slug} feature="Turmas e agenda" />;
  const supabase = await createClient();
  const [{ data: classes }, ref, staff] = await Promise.all([
    supabase
      .from("classes")
      .select("id, name, color, age_group, level, capacity, active, instructor_user_id, modality:modalities(name), schedules:class_schedules(id, weekday, start_time, end_time), enrollments:class_enrollments(student_id, ended_at)")
      .eq("academy_id", ctx.academy.id)
      .order("active", { ascending: false })
      .order("name"),
    getAcademyReference(supabase, ctx.academy.id),
    getStaff(supabase, ctx.academy.id),
  ]);
  const staffName = new Map(staff.map((s) => [s.user_id, s.name]));
  const dayLabel = new Map(WEEKDAY_OPTIONS.map((d) => [d.v, d.l.slice(0, 3)]));

  return (
    <div className="animate-rise">
      <SectionTabs tabs={sectionTabs(ctx, "classes")} active={`/a/${slug}/classes`} />
      <PageHeader title="Turmas" description="Horários recorrentes geram a agenda automaticamente, respeitando o fuso da academia." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          {(classes ?? []).length === 0 ? (
            <Card><EmptyState icon={<Layers className="size-5" />} title="Nenhuma turma ainda" description="Crie a primeira turma ao lado." /></Card>
          ) : (
            classes!.map((c) => {
              const enrolled = c.enrollments.filter((e) => !e.ended_at).length;
              return (
                <Link key={c.id} href={`/a/${slug}/classes/${c.id}`} className="block">
                  <Card className={`flex gap-4 p-4 transition hover:border-primary/40 ${c.active ? "" : "opacity-60"}`}>
                    <span className="w-1.5 shrink-0 rounded-full" style={{ background: c.color }} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{c.name}</span>
                        {!c.active && <Badge>Desativada</Badge>}
                        <Badge>{AGE_LABEL[c.age_group]}</Badge>
                        <Badge>{LEVEL_LABEL[c.level]}</Badge>
                      </div>
                      <div className="mt-1 text-sm text-muted">
                        {c.modality?.name ?? "Sem modalidade"} · {c.instructor_user_id ? staffName.get(c.instructor_user_id) ?? "Professor" : "Professor a definir"}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {c.schedules.sort((a, b) => ((a.weekday + 6) % 7) - ((b.weekday + 6) % 7) || a.start_time.localeCompare(b.start_time)).map((s) => (
                          <span key={s.id} className="rounded-lg bg-surface-2 px-2 py-0.5 text-xs tabular-nums">
                            {dayLabel.get(s.weekday)} {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <div className="font-display text-2xl font-bold">{enrolled}</div>
                      <div className="text-xs text-muted">{c.capacity ? `de ${c.capacity}` : "alunos"}</div>
                    </div>
                  </Card>
                </Link>
              );
            })
          )}
        </div>
        {ctx.isManager && (
          <Card className="h-fit">
            <CardHeader title="Nova turma" />
            <div className="p-5">
              <ClassForm
                action={createClass.bind(null, slug)}
                modalities={ref.modalities}
                instructors={staff}
                units={ref.units}
                withSlots
                submitLabel="Criar turma"
              />
            </div>
          </Card>
        )}
      </div>
    </div>
  );
}
