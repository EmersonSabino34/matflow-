"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, formObject, fromZod, ok, type ActionState } from "@/lib/actions";
import { BUCKETS, extensionFor, validateImage } from "@/lib/storage";
import { CURRENCIES, LOCALES } from "@/lib/domain/locales";
import type { Database } from "@/lib/supabase/database.types";

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Cor inválida.");

export async function updateIdentity(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({
      name: z.string().trim().min(2, "Informe o nome.").max(120),
      legal_name: z.string().trim().max(160).optional(),
      welcome_message: z.string().trim().max(500).optional(),
      brand_primary: hex,
      brand_accent: hex,
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);

  const supabase = await createClient();
  const patch: Database["public"]["Tables"]["academies"]["Update"] = {
    name: parsed.data.name,
    legal_name: parsed.data.legal_name ?? null,
    welcome_message: parsed.data.welcome_message ?? null,
    brand_primary: parsed.data.brand_primary,
    brand_accent: parsed.data.brand_accent,
  };
  for (const kind of ["logo", "cover"] as const) {
    const file = fd.get(kind);
    if (file instanceof File && file.size > 0) {
      const err = validateImage(file);
      if (err) return fail(err, { [kind]: [err] });
      const path = `${ctx.academy.id}/${kind}-${crypto.randomUUID()}.${extensionFor(file.type)}`;
      const { error } = await supabase.storage.from(BUCKETS.branding).upload(path, file, { contentType: file.type, cacheControl: "31536000" });
      if (error) return fail("Não foi possível enviar a imagem.");
      const previous = kind === "logo" ? ctx.academy.logo_path : ctx.academy.cover_path;
      if (previous) await supabase.storage.from(BUCKETS.branding).remove([previous]);
      if (kind === "logo") patch.logo_path = path;
      else patch.cover_path = path;
    }
  }
  const { error } = await supabase.from("academies").update(patch).eq("id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Identidade atualizada.");
}

export async function updateRegional(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({
      timezone: z.string().refine((tz) => Intl.supportedValuesOf("timeZone").includes(tz), "Fuso horário inválido."),
      locale: z.enum(LOCALES),
      currency: z.enum(CURRENCIES),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.from("academies").update(parsed.data).eq("id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Preferências regionais atualizadas.");
}

export async function updateRules(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({
      checkin_minutes_before: z.coerce.number().int().min(0).max(180),
      checkin_minutes_after: z.coerce.number().int().min(0).max(180),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const current = (ctx.academy.settings ?? {}) as Record<string, unknown>;
  const settings = {
    ...current,
    ...parsed.data,
    checkin_requires_confirmation: fd.get("checkin_requires_confirmation") === "on",
    app_checkin_enabled: fd.get("app_checkin_enabled") === "on",
    static_qr_enabled: fd.get("static_qr_enabled") === "on",
    community_members_can_post: fd.get("community_members_can_post") === "on",
  };
  const supabase = await createClient();
  const { error } = await supabase.from("academies").update({ settings }).eq("id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Regras atualizadas.");
}

export async function addUnit(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({ name: z.string().trim().min(1, "Informe o nome.").max(120), address: z.string().trim().max(300).optional(), city: z.string().trim().max(120).optional() })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { count } = await supabase.from("units").select("id", { count: "exact", head: true }).eq("academy_id", ctx.academy.id);
  const { data: limit } = await supabase.rpc("academy_limit", { p_academy: ctx.academy.id, p_key: "max_units" });
  if (limit !== null && limit !== undefined && (count ?? 0) >= limit) {
    return fail(`O plano atual permite ${limit} unidade(s). Faça upgrade para gerenciar mais unidades.`);
  }
  const { error } = await supabase.from("units").insert({ academy_id: ctx.academy.id, name: parsed.data.name, address: parsed.data.address ?? null, city: parsed.data.city ?? null });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Unidade adicionada.");
}
