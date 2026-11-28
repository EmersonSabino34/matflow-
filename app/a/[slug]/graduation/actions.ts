"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireManager, requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, formObject, fromZod, ok, type ActionState } from "@/lib/actions";
import { MODALITY_LABELS, rankRowsFor, type ModalityKind } from "@/lib/domain/ranks";

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Cor inválida.");
const optInt = (max: number) => z.coerce.number().int().min(0).max(max).optional();

export async function recordPromotion(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const parsed = z
    .object({
      student_id: z.uuid("Selecione o aluno."),
      modality_id: z.uuid("Selecione a modalidade."),
      rank_id: z.uuid("Selecione a faixa."),
      degree: z.coerce.number().int().min(0).max(10),
      promoted_at: z.iso.date("Data inválida."),
      notes: z.string().trim().max(1000).optional(),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("promotions").insert({
    academy_id: ctx.academy.id,
    ...parsed.data,
    notes: parsed.data.notes ?? null,
    promoted_by: ctx.user.id,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Graduação registrada no passaporte do aluno. A família foi notificada.");
}

export async function deletePromotion(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const id = z.uuid().safeParse(fd.get("promotion_id"));
  if (!id.success) return fail("Registro inválido.");
  const supabase = await createClient();
  const { error } = await supabase.from("promotions").delete().eq("id", id.data).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Registro removido (a ação fica no log de auditoria).");
}

export async function addModality(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({
      kind: z.enum(Object.keys(MODALITY_LABELS) as [ModalityKind, ...ModalityKind[]]),
      name: z.string().trim().min(1).max(60).optional(),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("modalities")
    .insert({ academy_id: ctx.academy.id, kind: parsed.data.kind, name: parsed.data.name ?? MODALITY_LABELS[parsed.data.kind] })
    .select("id")
    .single();
  if (error || !data) return fail(dbErrorMessage(error));
  const { error: rErr } = await supabase.from("ranks").insert(rankRowsFor(parsed.data.kind, ctx.academy.id, data.id));
  if (rErr) return fail(dbErrorMessage(rErr));
  refresh();
  return ok("Modalidade adicionada com o sistema de graduação inicial.");
}

export async function updateRank(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({
      id: z.uuid(),
      name: z.string().trim().min(1).max(60),
      color_primary: hex,
      color_secondary: hex.optional(),
      bar_color: hex.optional(),
      max_degrees: z.coerce.number().int().min(0).max(10),
      min_months: optInt(600),
      min_classes: optInt(10000),
      min_age: optInt(120),
      max_age: optInt(120),
      requirements: z.string().trim().max(2000).optional(),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const { id, ...v } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase
    .from("ranks")
    .update({
      ...v,
      color_secondary: fd.get("has_secondary") === "on" ? (v.color_secondary ?? null) : null,
      bar_color: fd.get("has_bar") === "on" ? (v.bar_color ?? null) : null,
      min_months: v.min_months ?? null,
      min_classes: v.min_classes ?? null,
      min_age: v.min_age ?? null,
      max_age: v.max_age ?? null,
      requirements: v.requirements ?? null,
    })
    .eq("id", id)
    .eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Faixa atualizada.");
}

export async function addRank(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({ modality_id: z.uuid(), audience: z.enum(["adult", "kids", "all"]), name: z.string().trim().min(1).max(60), color_primary: hex })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data: last } = await supabase
    .from("ranks")
    .select("position")
    .eq("modality_id", parsed.data.modality_id)
    .eq("audience", parsed.data.audience)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("ranks").insert({
    academy_id: ctx.academy.id,
    ...parsed.data,
    position: (last?.position ?? -1) + 1,
    max_degrees: 4,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Faixa adicionada ao final da sequência.");
}

export async function deleteRank(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const id = z.uuid().safeParse(fd.get("rank_id"));
  if (!id.success) return fail("Faixa inválida.");
  const supabase = await createClient();
  const { error } = await supabase.from("ranks").delete().eq("id", id.data).eq("academy_id", ctx.academy.id);
  if (error) {
    if (error.code === "23503") return fail("Esta faixa já foi usada em graduações e não pode ser removida. Renomeie-a se necessário.");
    return fail(dbErrorMessage(error));
  }
  refresh();
  return ok("Faixa removida.");
}
