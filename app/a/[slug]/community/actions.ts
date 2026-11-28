"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getAcademyContext, requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, fromZod, ok, type ActionState } from "@/lib/actions";

const MIME: Record<string, "image/jpeg" | "image/png" | "image/webp" | "image/gif"> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

export async function createPost(
  slug: string,
  input: { body: string; mediaPaths: string[]; visibility: "academy" | "staff" },
): Promise<ActionState> {
  const ctx = await getAcademyContext(slug);
  const parsed = z
    .object({
      body: z.string().trim().max(5000),
      mediaPaths: z.array(z.string().max(300)).max(4, "Máximo de 4 imagens por publicação."),
      visibility: z.enum(["academy", "staff"]),
    })
    .refine((v) => v.body.length > 0 || v.mediaPaths.length > 0, { message: "Escreva algo ou adicione uma foto." })
    .safeParse(input);
  if (!parsed.success) return fromZod(parsed.error);
  const v = parsed.data;
  if (v.visibility === "staff" && !ctx.isStaff) return fail("Apenas a equipe pode publicar para a equipe.");

  // Uploaded files must live in the caller's own folder of this academy.
  const prefix = `${ctx.academy.id}/${ctx.user.id}/`;
  for (const p of v.mediaPaths) {
    if (!p.startsWith(prefix) || p.includes("..") || !MIME[p.split(".").pop()?.toLowerCase() ?? ""]) {
      return fail("Arquivo de imagem inválido.");
    }
  }

  const supabase = await createClient();
  const { data: post, error } = await supabase
    .from("posts")
    .insert({ academy_id: ctx.academy.id, author_user_id: ctx.user.id, body: v.body, visibility: v.visibility })
    .select("id")
    .single();
  if (error || !post) return fail(dbErrorMessage(error, "Não foi possível publicar. Verifique se a academia permite publicações de membros."));

  if (v.mediaPaths.length) {
    const { error: mErr } = await supabase.from("post_media").insert(
      v.mediaPaths.map((path, i) => ({
        academy_id: ctx.academy.id,
        post_id: post.id,
        storage_path: path,
        mime_type: MIME[path.split(".").pop()!.toLowerCase()],
        position: i,
      })),
    );
    if (mErr) return fail(dbErrorMessage(mErr));
  }
  refresh();
  return ok("Publicado!");
}

export async function toggleReaction(slug: string, postId: string): Promise<ActionState> {
  const ctx = await getAcademyContext(slug);
  const supabase = await createClient();
  const { data: existing } = await supabase.from("post_reactions").select("post_id").eq("post_id", postId).eq("user_id", ctx.user.id).maybeSingle();
  const { error } = existing
    ? await supabase.from("post_reactions").delete().eq("post_id", postId).eq("user_id", ctx.user.id)
    : await supabase.from("post_reactions").insert({ post_id: postId, user_id: ctx.user.id, academy_id: ctx.academy.id });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok();
}

export async function addComment(slug: string, postId: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await getAcademyContext(slug);
  const body = z.string().trim().min(1, "Escreva um comentário.").max(2000).safeParse(fd.get("body"));
  if (!body.success) return fromZod(body.error);
  const supabase = await createClient();
  const { error } = await supabase.from("post_comments").insert({ academy_id: ctx.academy.id, post_id: postId, author_user_id: ctx.user.id, body: body.data });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok();
}

export async function moderatePost(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireStaff(slug);
  const parsed = z
    .object({ post_id: z.uuid(), op: z.enum(["pin", "unpin", "approve", "unapprove", "hide"]) })
    .safeParse({ post_id: fd.get("post_id"), op: fd.get("op") });
  if (!parsed.success) return fail("Ação inválida.");
  const patch =
    parsed.data.op === "pin" ? { pinned: true }
    : parsed.data.op === "unpin" ? { pinned: false }
    : parsed.data.op === "approve" ? { arena_approved: true }
    : parsed.data.op === "unapprove" ? { arena_approved: false }
    : { deleted_at: new Date().toISOString() };
  const supabase = await createClient();
  const { error } = await supabase.from("posts").update(patch).eq("id", parsed.data.post_id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok(
    parsed.data.op === "approve" ? "Aprovada para o telão."
    : parsed.data.op === "hide" ? "Publicação ocultada."
    : "Atualizado.",
  );
}

export async function deleteOwnPost(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await getAcademyContext(slug);
  const id = z.uuid().safeParse(fd.get("post_id"));
  if (!id.success) return fail("Publicação inválida.");
  const supabase = await createClient();
  const { data: media } = await supabase.from("post_media").select("storage_path").eq("post_id", id.data);
  const { error } = await supabase.from("posts").update({ deleted_at: new Date().toISOString() }).eq("id", id.data).eq("author_user_id", ctx.user.id);
  if (error) return fail(dbErrorMessage(error));
  if (media?.length) await supabase.storage.from("community").remove(media.map((m) => m.storage_path));
  refresh();
  return ok("Publicação removida.");
}

export async function deleteComment(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await getAcademyContext(slug);
  const id = z.uuid().safeParse(fd.get("comment_id"));
  if (!id.success) return fail("Comentário inválido.");
  const supabase = await createClient();
  const { error } = await supabase.from("post_comments").update({ deleted_at: new Date().toISOString() }).eq("id", id.data);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok();
}
