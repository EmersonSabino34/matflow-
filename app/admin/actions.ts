"use server";

import { notFound } from "next/navigation";
import { refresh } from "next/cache";
import { z } from "zod";
import { isPlatformAdmin, requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, formObject, fromZod, ok, type ActionState } from "@/lib/actions";

async function requirePlatformAdmin() {
  await requireUser();
  if (!(await isPlatformAdmin())) notFound();
}

export async function setAcademyStatus(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const parsed = z
    .object({ academy_id: z.uuid(), status: z.enum(["active", "suspended", "cancelled"]), reason: z.string().trim().min(3, "Informe o motivo.").max(500) })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("admin_set_academy_status", { p_academy: parsed.data.academy_id, p_status: parsed.data.status, p_reason: parsed.data.reason });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Status atualizado e registrado na auditoria.");
}

export async function updatePlan(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requirePlatformAdmin();
  const parsed = z
    .object({
      id: z.uuid(),
      name: z.string().trim().min(2).max(80),
      description: z.string().trim().max(500).optional(),
      price_monthly: z.coerce.number().min(0).max(100000),
      price_yearly: z.coerce.number().min(0).max(1000000),
      currency: z.string().regex(/^[A-Z]{3}$/),
      trial_days: z.coerce.number().int().min(0).max(90),
      features: z.string().trim(),
      limits: z.string().trim(),
      stripe_price_monthly_id: z.string().trim().regex(/^price_[A-Za-z0-9]+$/, "ID de preço Stripe inválido.").optional(),
      stripe_price_yearly_id: z.string().trim().regex(/^price_[A-Za-z0-9]+$/, "ID de preço Stripe inválido.").optional(),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  let limits: Record<string, number>;
  try {
    limits = JSON.parse(parsed.data.limits || "{}");
    if (typeof limits !== "object" || Array.isArray(limits) || Object.values(limits).some((v) => typeof v !== "number")) throw new Error();
  } catch {
    return fail("Limites devem ser um JSON de números, ex.: {\"max_students\": 250}", { limits: ["JSON inválido."] });
  }
  const features = parsed.data.features.split(/[\s,]+/).filter(Boolean);
  const supabase = await createClient();
  const { error } = await supabase
    .from("saas_plans")
    .update({
      name: parsed.data.name,
      description: parsed.data.description ?? "",
      price_monthly_cents: Math.round(parsed.data.price_monthly * 100),
      price_yearly_cents: Math.round(parsed.data.price_yearly * 100),
      currency: parsed.data.currency,
      trial_days: parsed.data.trial_days,
      features,
      limits,
      is_public: fd.get("is_public") === "on",
      stripe_price_monthly_id: parsed.data.stripe_price_monthly_id ?? null,
      stripe_price_yearly_id: parsed.data.stripe_price_yearly_id ?? null,
    })
    .eq("id", parsed.data.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Plano atualizado.");
}
