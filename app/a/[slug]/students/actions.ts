"use server";

import { redirect } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { getAcademyContext, requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, formObject, fromZod, ok, type ActionState } from "@/lib/actions";
import { BUCKETS, extensionFor, validateImage } from "@/lib/storage";
import { inviteMember } from "@/lib/domain/invitations";
import type { ConsentType } from "@/lib/domain/consents";

const optionalText = (max: number) => z.string().trim().max(max).optional();

const studentFields = z.object({
  full_name: z.string().trim().min(2, "Informe o nome completo.").max(120),
  display_name: optionalText(60),
  birth_date: z.iso.date("Data inválida.").optional(),
  email: z.email("E-mail inválido.").trim().toLowerCase().optional(),
  phone: optionalText(32),
  address: optionalText(300),
  emergency_contact_name: optionalText(120),
  emergency_contact_phone: optionalText(32),
  unit_id: z.uuid().optional(),
  status: z.enum(["active", "trial", "paused", "inactive"]),
  enrolled_at: z.iso.date("Data inválida."),
});

const createExtras = z.object({
  modality_id: z.uuid().optional(),
  rank_id: z.uuid().optional(),
  degree: z.coerce.number().int().min(0).max(10).optional(),
  guardian_name: optionalText(120),
  guardian_email: z.email("E-mail do responsável inválido.").trim().toLowerCase().optional(),
  guardian_phone: optionalText(32),
  guardian_relationship: optionalText(40),
  consent_by: optionalText(120),
});

const CONSENT_KEYS: ConsentType[] = ["image", "arena_display", "community", "communication", "event_participation", "ai_processing"];

async function uploadStudentPhoto(supabase: Awaited<ReturnType<typeof createClient>>, academyId: string, studentId: string, file: File) {
  const path = `${academyId}/${studentId}/${crypto.randomUUID()}.${extensionFor(file.type)}`;
  const { error } = await supabase.storage.from(BUCKETS.studentPhotos).upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { error };
  await supabase.from("students").update({ photo_path: path }).eq("id", studentId);
  return { path };
}

export async function createStudent(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const raw = formObject(fd);
  const parsed = studentFields.extend(createExtras.shape).safeParse(raw);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const photo = fd.get("photo") instanceof File ? (fd.get("photo") as File) : null;
  const photoError = validateImage(photo);
  if (photoError) return fail(photoError, { photo: [photoError] });

  const supabase = await createClient();
  const { data: student, error } = await supabase
    .from("students")
    .insert({
      academy_id: ctx.academy.id,
      full_name: v.full_name,
      display_name: v.display_name ?? null,
      birth_date: v.birth_date ?? null,
      email: v.email ?? null,
      phone: v.phone ?? null,
      address: v.address ?? null,
      emergency_contact_name: v.emergency_contact_name ?? null,
      emergency_contact_phone: v.emergency_contact_phone ?? null,
      unit_id: v.unit_id ?? null,
      status: v.status,
      enrolled_at: v.enrolled_at,
    })
    .select("id")
    .single();
  if (error || !student) return fail(dbErrorMessage(error));

  const warnings: string[] = [];
  if (photo && photo.size > 0) {
    const up = await uploadStudentPhoto(supabase, ctx.academy.id, student.id, photo);
    if (up.error) warnings.push("foto");
  }
  if (v.modality_id && v.rank_id) {
    const { error: pErr } = await supabase.from("promotions").insert({
      academy_id: ctx.academy.id,
      student_id: student.id,
      modality_id: v.modality_id,
      rank_id: v.rank_id,
      degree: v.degree ?? 0,
      promoted_at: v.enrolled_at,
      is_initial: true,
      notes: "Graduação registrada no cadastro",
    });
    if (pErr) warnings.push("graduação inicial");
  }
  if (v.guardian_name) {
    const { error: gErr } = await supabase.from("student_guardians").insert({
      academy_id: ctx.academy.id,
      student_id: student.id,
      name: v.guardian_name,
      email: v.guardian_email ?? null,
      phone: v.guardian_phone ?? null,
      relationship: v.guardian_relationship ?? null,
    });
    if (gErr) warnings.push("responsável");
  }
  const granted = CONSENT_KEYS.filter((k) => fd.get(`consent_${k}`) === "on");
  if (granted.length) {
    const by = v.consent_by ?? v.guardian_name ?? v.full_name;
    const { error: cErr } = await supabase.from("consents").insert(
      granted.map((type) => ({
        academy_id: ctx.academy.id,
        student_id: student.id,
        type,
        granted: true,
        granted_by_user_id: ctx.user.id,
        granted_by_name: by,
        method: "paper" as const,
      })),
    );
    if (cErr) warnings.push("autorizações");
  }

  redirect(`/a/${slug}/students/${student.id}${warnings.length ? `?warn=${encodeURIComponent(warnings.join(","))}` : ""}`);
}

export async function updateStudent(slug: string, studentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const parsed = studentFields.safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  const photo = fd.get("photo") instanceof File ? (fd.get("photo") as File) : null;
  const photoError = validateImage(photo);
  if (photoError) return fail(photoError, { photo: [photoError] });

  const supabase = await createClient();
  const { error } = await supabase
    .from("students")
    .update({
      full_name: v.full_name,
      display_name: v.display_name ?? null,
      birth_date: v.birth_date ?? null,
      email: v.email ?? null,
      phone: v.phone ?? null,
      address: v.address ?? null,
      emergency_contact_name: v.emergency_contact_name ?? null,
      emergency_contact_phone: v.emergency_contact_phone ?? null,
      unit_id: v.unit_id ?? null,
      status: v.status,
      enrolled_at: v.enrolled_at,
    })
    .eq("id", studentId)
    .eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  if (photo && photo.size > 0) {
    const up = await uploadStudentPhoto(supabase, ctx.academy.id, studentId, photo);
    if (up.error) return fail("Dados salvos, mas não foi possível enviar a foto.");
  }
  redirect(`/a/${slug}/students/${studentId}`);
}

export async function addGuardian(slug: string, studentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const parsed = z
    .object({
      name: z.string().trim().min(2, "Informe o nome.").max(120),
      email: z.email("E-mail inválido.").trim().toLowerCase().optional(),
      phone: optionalText(32),
      relationship: optionalText(40),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("student_guardians").insert({
    academy_id: ctx.academy.id,
    student_id: studentId,
    name: parsed.data.name,
    email: parsed.data.email ?? null,
    phone: parsed.data.phone ?? null,
    relationship: parsed.data.relationship ?? null,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Responsável adicionado.");
}

export async function removeGuardian(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const id = z.uuid().safeParse(fd.get("guardian_id"));
  if (!id.success) return fail("Responsável inválido.");
  const supabase = await createClient();
  const { error } = await supabase.from("student_guardians").delete().eq("id", id.data).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Responsável removido.");
}

/** Sends an account invitation linked to this student (as student or guardian). */
export async function inviteForStudent(slug: string, studentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const parsed = z
    .object({ email: z.email("E-mail inválido.").trim().toLowerCase(), role: z.enum(["student", "guardian"]) })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data: student } = await supabase.from("students").select("full_name").eq("id", studentId).single();
  const result = await inviteMember(supabase, {
    academyId: ctx.academy.id,
    academyName: ctx.academy.name,
    email: parsed.data.email,
    roles: [parsed.data.role],
    studentId,
    studentName: student?.full_name,
  });
  if (!result.ok) return fail(dbErrorMessage(result.error));
  refresh();
  return ok(
    result.outcome.email.sent ? "Convite enviado por e-mail." : "Convite criado. Copie o link e envie à pessoa.",
    { link: result.outcome.link, emailed: result.outcome.email.sent },
  );
}

/**
 * Records a consent decision. Staff record paper/e-sign forms (with the name
 * of who signed); families record in-app with their own account.
 */
export async function recordConsent(slug: string, studentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await getAcademyContext(slug);
  const parsed = z
    .object({
      type: z.enum(["image", "ai_processing", "arena_display", "community", "communication", "event_participation"]),
      granted: z.enum(["true", "false"]),
      granted_by_name: optionalText(120),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);

  const supabase = await createClient();
  let name = parsed.data.granted_by_name;
  let method: "paper" | "in_app" = "paper";
  if (!ctx.isStaff || !name) {
    const { data: profile } = await supabase.from("profiles").select("full_name").eq("id", ctx.user.id).single();
    name = profile?.full_name || ctx.user.email || "Usuário";
    method = "in_app";
  }
  const { error } = await supabase.from("consents").insert({
    academy_id: ctx.academy.id,
    student_id: studentId,
    type: parsed.data.type,
    granted: parsed.data.granted === "true",
    granted_by_user_id: ctx.user.id,
    granted_by_name: name,
    method,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok(parsed.data.granted === "true" ? "Autorização registrada." : "Autorização revogada.");
}

export async function addNote(slug: string, studentId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const body = z.string().trim().min(1, "Escreva a observação.").max(4000).safeParse(fd.get("body"));
  if (!body.success) return fromZod(body.error);
  const supabase = await createClient();
  const { error } = await supabase.from("student_notes").insert({
    academy_id: ctx.academy.id,
    student_id: studentId,
    author_user_id: ctx.user.id,
    body: body.data,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Observação salva.");
}

export async function deleteStudent(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  if (!ctx.isManager) return fail("Apenas gestores podem excluir alunos.");
  const id = z.uuid().safeParse(fd.get("student_id"));
  const confirm = fd.get("confirm_name");
  if (!id.success) return fail("Aluno inválido.");
  const supabase = await createClient();
  const { data: student } = await supabase.from("students").select("full_name, photo_path").eq("id", id.data).single();
  if (!student) return fail("Aluno não encontrado.");
  if (typeof confirm !== "string" || confirm.trim() !== student.full_name) {
    return fail("Digite o nome completo exatamente como está para confirmar.");
  }
  // Remove stored photos first (RGPD: erasure includes files).
  const { data: files } = await supabase.storage.from(BUCKETS.studentPhotos).list(`${ctx.academy.id}/${id.data}`);
  if (files?.length) {
    await supabase.storage.from(BUCKETS.studentPhotos).remove(files.map((f) => `${ctx.academy.id}/${id.data}/${f.name}`));
  }
  const { error } = await supabase.from("students").delete().eq("id", id.data).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  redirect(`/a/${slug}/students`);
}
