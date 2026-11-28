"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { getAcademyContext, requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, formObject, fromZod, ok, type ActionState } from "@/lib/actions";
import { zonedTimeToUtc } from "@/lib/domain/sessions";

const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Data e hora inválidas.");

const eventSchema = z.object({
  title: z.string().trim().min(2, "Informe o título.").max(140),
  type: z.enum(["seminar", "competition", "graduation", "special_class", "open_mat", "camp", "workshop", "party", "other"]),
  description: z.string().trim().max(5000).optional(),
  location: z.string().trim().max(300).optional(),
  starts_at: localDateTime,
  ends_at: localDateTime.optional(),
  capacity: z.coerce.number().int().min(1).max(10000).optional(),
  price: z.coerce.number().min(0).max(100000).optional(),
  registration_deadline: localDateTime.optional(),
});

function toUtc(local: string | undefined, tz: string) {
  if (!local) return null;
  const [date, time] = local.split("T");
  return zonedTimeToUtc(date, time, tz);
}

export async function createEvent(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const parsed = eventSchema.safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const tz = ctx.academy.timezone;
  const starts = toUtc(v.starts_at, tz)!;
  const ends = toUtc(v.ends_at, tz);
  if (ends && ends < starts) return fail("O término deve ser depois do início.", { ends_at: ["O término deve ser depois do início."] });

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("events")
    .insert({
      academy_id: ctx.academy.id,
      title: v.title,
      type: v.type,
      description: v.description ?? null,
      location: v.location ?? null,
      starts_at: starts,
      ends_at: ends,
      capacity: v.capacity ?? null,
      price_cents: v.price !== undefined ? Math.round(v.price * 100) : null,
      registration_deadline: toUtc(v.registration_deadline, tz),
      registration_open: fd.get("registration_open") === "on",
      created_by: ctx.user.id,
    })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorMessage(error));
  redirect(`/a/${slug}/events/${data.id}`);
}

export async function register(slug: string, eventId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await getAcademyContext(slug);
  const student = z.uuid().safeParse(fd.get("student_id"));
  if (!student.success) return fail("Selecione o participante.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("register_for_event", { p_event: eventId, p_student: student.data });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok(data === "waitlisted" ? "Evento lotado: inscrição na lista de espera. Avisaremos se abrir vaga." : "Inscrição confirmada!");
}

export async function cancelRegistration(slug: string, eventId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await getAcademyContext(slug);
  const student = z.uuid().safeParse(fd.get("student_id"));
  if (!student.success) return fail("Participante inválido.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_event_registration", { p_event: eventId, p_student: student.data });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Inscrição cancelada.");
}

export async function markAttended(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireStaff(slug);
  const id = z.uuid().safeParse(fd.get("registration_id"));
  if (!id.success) return fail("Inscrição inválida.");
  const attended = fd.get("attended") === "true";
  const supabase = await createClient();
  const { error } = await supabase.from("event_registrations").update({ status: attended ? "attended" : "registered" }).eq("id", id.data);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok();
}

export async function setEventState(slug: string, eventId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const op = fd.get("op");
  const supabase = await createClient();
  const patch =
    op === "close" ? { registration_open: false }
    : op === "open" ? { registration_open: true }
    : op === "cancel" ? { cancelled_at: new Date().toISOString(), registration_open: false }
    : null;
  if (!patch) return fail("Ação inválida.");
  const { error } = await supabase.from("events").update(patch).eq("id", eventId).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok(op === "cancel" ? "Evento cancelado." : "Inscrições atualizadas.");
}
