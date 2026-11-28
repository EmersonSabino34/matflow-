"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, formObject, fromZod, ok, type ActionState } from "@/lib/actions";

const KINDS = ["welcome", "birthdays", "schedule_today", "announcement", "events", "recent_graduations", "community_photos", "checkin_qr"] as const;

export async function claimDisplay(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({ code: z.string().trim().regex(/^[A-Za-z0-9]{6}$/, "O código tem 6 caracteres."), name: z.string().trim().max(80).optional(), unit_id: z.uuid().optional() })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { count } = await supabase.from("arena_displays").select("id", { count: "exact", head: true }).eq("academy_id", ctx.academy.id).is("revoked_at", null);
  const { data: limit } = await supabase.rpc("academy_limit", { p_academy: ctx.academy.id, p_key: "max_displays" });
  if (typeof limit === "number" && (count ?? 0) >= limit) return fail(`O plano atual permite ${limit} telão(ões) conectado(s).`);
  const { error } = await supabase.rpc("arena_claim_pairing", {
    p_code: parsed.data.code,
    p_academy: ctx.academy.id,
    p_name: parsed.data.name ?? "Telão",
    p_unit: parsed.data.unit_id,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Telão conectado! Ele começa a exibir a playlist em alguns segundos.");
}

export async function sendCommand(slug: string, displayId: string, type: string): Promise<ActionState> {
  await requireManager(slug);
  const supabase = await createClient();
  const { error } = await supabase.rpc("arena_send_command", { p_display: displayId, p_command: { type } });
  if (error) return fail(dbErrorMessage(error));
  return ok();
}

export async function updateDisplay(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z.object({ display_id: z.uuid(), name: z.string().trim().min(1).max(80) }).safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase
    .from("arena_displays")
    .update({ name: parsed.data.name, effects_enabled: fd.get("effects_enabled") === "on" })
    .eq("id", parsed.data.display_id)
    .eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Telão atualizado.");
}

export async function revokeDisplay(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const id = z.uuid().safeParse(fd.get("display_id"));
  if (!id.success) return fail("Telão inválido.");
  const supabase = await createClient();
  const { error } = await supabase.from("arena_displays").update({ revoked_at: new Date().toISOString() }).eq("id", id.data).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Telão desconectado. O dispositivo volta para a tela de pareamento.");
}

export async function addItem(slug: string, playlistId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({
      kind: z.enum(KINDS),
      duration_seconds: z.coerce.number().int().min(5).max(300),
      title: z.string().trim().max(120).optional(),
      body: z.string().trim().max(600).optional(),
    })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  if (parsed.data.kind === "announcement" && !parsed.data.title) return fail("Informe o título do aviso.", { title: ["Obrigatório para avisos."] });
  const supabase = await createClient();
  const { data: last } = await supabase.from("arena_playlist_items").select("position").eq("playlist_id", playlistId).order("position", { ascending: false }).limit(1).maybeSingle();
  const { error } = await supabase.from("arena_playlist_items").insert({
    academy_id: ctx.academy.id,
    playlist_id: playlistId,
    kind: parsed.data.kind,
    duration_seconds: parsed.data.duration_seconds,
    position: (last?.position ?? -1) + 1,
    config: parsed.data.kind === "announcement" ? { title: parsed.data.title, body: parsed.data.body ?? "" } : {},
  });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Adicionado à playlist.");
}

export async function updateItem(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z
    .object({ item_id: z.uuid(), duration_seconds: z.coerce.number().int().min(5).max(300), title: z.string().trim().max(120).optional(), body: z.string().trim().max(600).optional() })
    .safeParse(formObject(fd));
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { data: item } = await supabase.from("arena_playlist_items").select("kind").eq("id", parsed.data.item_id).single();
  const { error } = await supabase
    .from("arena_playlist_items")
    .update({
      duration_seconds: parsed.data.duration_seconds,
      enabled: fd.get("enabled") === "on",
      ...(item?.kind === "announcement" ? { config: { title: parsed.data.title ?? "", body: parsed.data.body ?? "" } } : {}),
    })
    .eq("id", parsed.data.item_id)
    .eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Salvo.");
}

export async function moveItem(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const parsed = z.object({ item_id: z.uuid(), dir: z.enum(["up", "down"]) }).safeParse(formObject(fd));
  if (!parsed.success) return fail("Ação inválida.");
  const supabase = await createClient();
  const { data: item } = await supabase.from("arena_playlist_items").select("id, playlist_id, position").eq("id", parsed.data.item_id).eq("academy_id", ctx.academy.id).single();
  if (!item) return fail("Item não encontrado.");
  const { data: all } = await supabase.from("arena_playlist_items").select("id, position").eq("playlist_id", item.playlist_id).order("position");
  const list = all ?? [];
  const i = list.findIndex((x) => x.id === item.id);
  const j = parsed.data.dir === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= list.length) return ok();
  [list[i], list[j]] = [list[j], list[i]];
  // Rewrite positions sequentially.
  await Promise.all(list.map((x, pos) => supabase.from("arena_playlist_items").update({ position: pos }).eq("id", x.id)));
  refresh();
  return ok();
}

export async function deleteItem(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const id = z.uuid().safeParse(fd.get("item_id"));
  if (!id.success) return fail("Item inválido.");
  const supabase = await createClient();
  const { error } = await supabase.from("arena_playlist_items").delete().eq("id", id.data).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Removido da playlist.");
}
