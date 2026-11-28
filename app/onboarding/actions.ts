"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, fromZod, type ActionState } from "@/lib/actions";
import { SLUG_PATTERN, slugify } from "@/lib/utils";
import { COUNTRY_PRESETS, CURRENCIES, LOCALES } from "@/lib/domain/locales";
import { MODALITY_LABELS, rankRowsFor, type ModalityKind } from "@/lib/domain/ranks";

const schema = z.object({
  name: z.string().trim().min(2, "Informe o nome da academia.").max(120),
  slug: z.string().trim().toLowerCase().regex(SLUG_PATTERN, "Use 3–48 letras minúsculas, números e hífens."),
  country: z.enum(Object.keys(COUNTRY_PRESETS) as [string, ...string[]]),
  timezone: z.string().min(3).max(64),
  currency: z.enum(CURRENCIES),
  locale: z.enum(LOCALES),
  modality: z.enum(Object.keys(MODALITY_LABELS) as [ModalityKind, ...ModalityKind[]]),
});

export async function createAcademy(_prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireUser();
  const raw = Object.fromEntries(fd) as Record<string, string>;
  // Fall back to a slug derived from the name (e.g. form submitted before hydration).
  if (!raw.slug?.trim() && raw.name) raw.slug = slugify(raw.name);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;

  const supabase = await createClient();
  const { data: academyId, error } = await supabase.rpc("create_academy", {
    p_name: v.name,
    p_slug: v.slug,
    p_country: v.country,
    p_timezone: v.timezone,
    p_currency: v.currency,
    p_locale: v.locale,
  });
  if (error || !academyId) {
    const message = dbErrorMessage(error);
    return error?.message.includes("slug_taken") ? fail(message, { slug: [message] }) : fail(message);
  }

  // First modality with its editable rank template.
  const { data: modality, error: mErr } = await supabase
    .from("modalities")
    .insert({ academy_id: academyId, name: MODALITY_LABELS[v.modality], kind: v.modality })
    .select("id")
    .single();
  if (!mErr && modality) {
    await supabase.from("ranks").insert(rankRowsFor(v.modality, academyId, modality.id));
  }

  redirect(`/a/${v.slug}/setup`);
}
