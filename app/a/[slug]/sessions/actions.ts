"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, formObject, fromZod, ok, type ActionState } from "@/lib/actions";
import { zonedTimeToUtc } from "@/lib/domain/sessions";
import { publicEnv } from "@/lib/env";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Horário inválido.");

export async function setAttendance(slug: string, sessionId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const parsed = z
    .object({
      student_id: z.uuid(),
      status: z.enum(["present", "absent", "excused"]),
      justification: z.string().trim().max(300).optional(),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("attendances")
    .select("id, status")
    .eq("session_id", sessionId)
    .eq("student_id", parsed.data.student_id)
    .maybeSingle();

  const { error } = existing
    ? await supabase
        .from("attendances")
        .update({ status: parsed.data.status, justification: parsed.data.justification ?? null, recorded_by: ctx.user.id })
        .eq("id", existing.id)
    : await supabase.from("attendances").insert({
        academy_id: ctx.academy.id,
        session_id: sessionId,
        student_id: parsed.data.student_id,
        status: parsed.data.status,
        method: "instructor",
        justification: parsed.data.justification ?? null,
        recorded_by: ctx.user.id,
      });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok();
}

export async function confirmPending(slug: string, sessionId: string): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const { error } = await supabase
    .from("attendances")
    .update({ status: "present", recorded_by: ctx.user.id })
    .eq("session_id", sessionId)
    .eq("status", "pending");
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Check-ins confirmados.");
}

/**
 * One-click roll call: everyone enrolled without a record becomes present and
 * pending check-ins are confirmed. Absences and justifications already marked
 * are explicit decisions and are left untouched.
 */
export async function markAllPresent(slug: string, sessionId: string): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const { data: session } = await supabase
    .from("class_sessions")
    .select("id, status")
    .eq("id", sessionId)
    .eq("academy_id", ctx.academy.id)
    .maybeSingle();
  if (!session) return fail("Aula não encontrada.");
  if (session.status === "cancelled") return fail("Esta aula foi cancelada.");

  const { data: roster, error: rosterError } = await supabase.rpc("session_roster", { p_session: sessionId });
  if (rosterError) return fail(dbErrorMessage(rosterError));
  const missing = (roster ?? []).filter((r) => r.enrolled && !r.status);
  const pending = (roster ?? []).filter((r) => r.status === "pending").length;

  if (missing.length > 0) {
    const { error } = await supabase.from("attendances").insert(
      missing.map((r) => ({
        academy_id: ctx.academy.id,
        session_id: sessionId,
        student_id: r.student_id,
        status: "present" as const,
        method: "instructor" as const,
        recorded_by: ctx.user.id,
      })),
    );
    if (error) return fail(dbErrorMessage(error));
  }
  if (pending > 0) {
    const { error } = await supabase
      .from("attendances")
      .update({ status: "present", recorded_by: ctx.user.id })
      .eq("session_id", sessionId)
      .eq("status", "pending");
    if (error) return fail(dbErrorMessage(error));
  }
  refresh();
  const total = missing.length + pending;
  return ok(total ? `${total} ${total === 1 ? "presença registrada" : "presenças registradas"}.` : "Nenhum aluno sem registro.");
}

export async function closeSession(slug: string, sessionId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireStaff(slug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("close_session", { p_session: sessionId, p_mark_absent: fd.get("mark_absent") === "on" });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok(data ? `Chamada encerrada. ${data} falta(s) registrada(s).` : "Chamada encerrada.");
}

export async function cancelSession(slug: string, sessionId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireStaff(slug);
  const reason = z.string().trim().max(300).optional().safeParse(formObject(fd).reason);
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_session", { p_session: sessionId, p_reason: reason.success ? (reason.data ?? "") : "" });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Aula cancelada. Alunos matriculados foram notificados.");
}

export async function rescheduleSession(slug: string, sessionId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const parsed = z
    .object({ date: z.iso.date("Data inválida."), start: time, end: time })
    .refine((v) => v.end > v.start, { message: "O término deve ser depois do início.", path: ["end"] })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const tz = ctx.academy.timezone;
  const supabase = await createClient();
  const { data: newId, error } = await supabase.rpc("reschedule_session", {
    p_session: sessionId,
    p_starts_at: zonedTimeToUtc(parsed.data.date, parsed.data.start, tz),
    p_ends_at: zonedTimeToUtc(parsed.data.date, parsed.data.end, tz),
  });
  if (error || !newId) return fail(dbErrorMessage(error));
  redirect(`/a/${slug}/sessions/${newId}`);
}

export async function createSpecialSession(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const parsed = z
    .object({
      class_id: z.uuid("Selecione a turma."),
      date: z.iso.date("Data inválida."),
      start: time,
      end: time,
      title: z.string().trim().max(120).optional(),
    })
    .refine((v) => v.end > v.start, { message: "O término deve ser depois do início.", path: ["end"] })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data: cls } = await supabase.from("classes").select("unit_id, instructor_user_id").eq("id", parsed.data.class_id).maybeSingle();
  if (!cls) return fail("Turma não encontrada.");
  const tz = ctx.academy.timezone;
  const { data, error } = await supabase
    .from("class_sessions")
    .insert({
      academy_id: ctx.academy.id,
      class_id: parsed.data.class_id,
      unit_id: cls.unit_id,
      instructor_user_id: cls.instructor_user_id,
      starts_at: zonedTimeToUtc(parsed.data.date, parsed.data.start, tz),
      ends_at: zonedTimeToUtc(parsed.data.date, parsed.data.end, tz),
      title: parsed.data.title ?? null,
      is_special: true,
    })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorMessage(error));
  redirect(`/a/${slug}/sessions/${data.id}`);
}

/** Rotating QR token for a session (signed by the database). */
export async function sessionCheckinToken(slug: string, sessionId: string): Promise<{ url: string } | { error: string }> {
  await requireStaff(slug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_checkin_token", { p_kind: "s", p_ref: sessionId });
  if (error || !data) return { error: dbErrorMessage(error) };
  return { url: `${publicEnv.NEXT_PUBLIC_APP_URL}/c/${data}` };
}

/** Rotating (or static, for printed posters) academy-wide QR token. */
export async function academyCheckinToken(slug: string, isStatic: boolean): Promise<{ url: string } | { error: string }> {
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_checkin_token", { p_kind: "a", p_ref: ctx.academy.id, p_static: isStatic });
  if (error || !data) return { error: dbErrorMessage(error) };
  return { url: `${publicEnv.NEXT_PUBLIC_APP_URL}/c/${data}` };
}
