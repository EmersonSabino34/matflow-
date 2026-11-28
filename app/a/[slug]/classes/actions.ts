"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireManager, requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, formObject, fromZod, ok, type ActionState } from "@/lib/actions";
import { ensureUpcomingSessions } from "@/lib/domain/sessions";
import { todayIn } from "@/lib/format";

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Cor inválida.");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido.");

const classSchema = z.object({
  name: z.string().trim().min(2, "Informe o nome da turma.").max(80),
  description: z.string().trim().max(1000).optional(),
  modality_id: z.uuid().optional(),
  instructor_user_id: z.uuid().optional(),
  unit_id: z.uuid().optional(),
  age_group: z.enum(["kids", "juniors", "adults", "all"]),
  level: z.enum(["beginner", "intermediate", "advanced", "all"]),
  capacity: z.coerce.number().int().min(1).max(500).optional(),
  min_age: z.coerce.number().int().min(0).max(120).optional(),
  max_age: z.coerce.number().int().min(0).max(120).optional(),
  color: hex,
});

function readSlots(fd: FormData) {
  const days = fd.getAll("slot_weekday").map(String);
  const starts = fd.getAll("slot_start").map(String);
  const ends = fd.getAll("slot_end").map(String);
  const slots: { weekday: number; start_time: string; end_time: string }[] = [];
  for (let i = 0; i < days.length; i++) {
    if (!days[i] || !starts[i] || !ends[i]) continue;
    const parsed = z
      .object({ weekday: z.coerce.number().int().min(0).max(6), start_time: time, end_time: time })
      .refine((v) => v.end_time > v.start_time, { message: "O término deve ser depois do início." })
      .safeParse({ weekday: days[i], start_time: starts[i], end_time: ends[i] });
    if (!parsed.success) return { error: parsed.error.issues[0].message };
    slots.push(parsed.data);
  }
  return { slots };
}

function classRow(v: z.infer<typeof classSchema>) {
  return {
    name: v.name,
    description: v.description ?? null,
    modality_id: v.modality_id ?? null,
    instructor_user_id: v.instructor_user_id ?? null,
    unit_id: v.unit_id ?? null,
    age_group: v.age_group,
    level: v.level,
    capacity: v.capacity ?? null,
    min_age: v.min_age ?? null,
    max_age: v.max_age ?? null,
    color: v.color,
  };
}

export async function createClass(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = classSchema.safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const slots = readSlots(fd);
  if ("error" in slots) return fail(slots.error ?? "Horário inválido.");

  const supabase = await createClient();
  const { data: cls, error } = await supabase
    .from("classes")
    .insert({ academy_id: ctx.academy.id, ...classRow(parsed.data) })
    .select("id")
    .single();
  if (error || !cls) return fail(dbErrorMessage(error));

  if (slots.slots.length) {
    const today = todayIn(ctx.academy.timezone);
    const { error: sErr } = await supabase
      .from("class_schedules")
      .insert(slots.slots.map((s) => ({ ...s, academy_id: ctx.academy.id, class_id: cls.id, valid_from: today })));
    if (sErr) return fail(dbErrorMessage(sErr));
    await ensureUpcomingSessions(supabase, ctx.academy.id, ctx.academy.timezone);
  }
  redirect(`/a/${slug}/classes/${cls.id}`);
}

export async function updateClass(slug: string, classId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = classSchema.safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("classes").update(classRow(parsed.data)).eq("id", classId).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Turma atualizada. Aulas futuras receberam o novo professor/unidade.");
}

export async function addSchedule(slug: string, classId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const slots = readSlots(fd);
  if ("error" in slots) return fail(slots.error ?? "Horário inválido.");
  if (!slots.slots.length) return fail("Informe dia e horários.");
  const supabase = await createClient();
  const { error } = await supabase
    .from("class_schedules")
    .insert(slots.slots.map((s) => ({ ...s, academy_id: ctx.academy.id, class_id: classId, valid_from: todayIn(ctx.academy.timezone) })));
  if (error) return fail(dbErrorMessage(error));
  await ensureUpcomingSessions(supabase, ctx.academy.id, ctx.academy.timezone);
  refresh();
  return ok("Horário adicionado e agenda atualizada.");
}

export async function removeSchedule(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const id = z.uuid().safeParse(fd.get("schedule_id"));
  if (!id.success) return fail("Horário inválido.");
  const supabase = await createClient();
  // Future untouched sessions are removed by a DB trigger; past ones keep their history.
  const { error } = await supabase.from("class_schedules").delete().eq("id", id.data).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Horário removido.");
}

export async function enrollStudents(slug: string, classId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const ids = z.array(z.uuid()).min(1, "Selecione ao menos um aluno.").safeParse(fd.getAll("student_id").map(String));
  if (!ids.success) return fromZod(ids.error);
  const supabase = await createClient();
  const today = todayIn(ctx.academy.timezone);
  const { error } = await supabase.from("class_enrollments").upsert(
    ids.data.map((student_id) => ({ academy_id: ctx.academy.id, class_id: classId, student_id, enrolled_at: today, ended_at: null })),
    { onConflict: "class_id,student_id" },
  );
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok(`${ids.data.length} aluno(s) matriculado(s) na turma.`);
}

export async function unenrollStudent(slug: string, classId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const id = z.uuid().safeParse(fd.get("student_id"));
  if (!id.success) return fail("Aluno inválido.");
  const supabase = await createClient();
  // Keep the enrollment period for statistics; just close it.
  const { error } = await supabase
    .from("class_enrollments")
    .update({ ended_at: todayIn(ctx.academy.timezone) })
    .eq("class_id", classId)
    .eq("student_id", id.data);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Aluno removido da turma.");
}

export async function setClassActive(slug: string, classId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const active = fd.get("active") === "true";
  const supabase = await createClient();
  const { error } = await supabase.from("classes").update({ active }).eq("id", classId).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  if (!active) {
    // Stop future sessions without check-ins.
    await supabase
      .from("class_sessions")
      .update({ status: "cancelled", cancel_reason: "Turma desativada" })
      .eq("class_id", classId)
      .eq("status", "scheduled")
      .gt("starts_at", new Date().toISOString());
  } else {
    await ensureUpcomingSessions(supabase, ctx.academy.id, ctx.academy.timezone);
  }
  refresh();
  return ok(active ? "Turma reativada." : "Turma desativada. Aulas futuras foram canceladas.");
}
