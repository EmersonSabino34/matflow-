import type { Metadata } from "next";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import { MessagesSquare, MoreHorizontal, Pin, Tv } from "lucide-react";
import { getAcademyContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { profileNames } from "@/lib/domain/academy-data";
import { formatDateTime } from "@/lib/format";
import { BUCKETS, signPaths } from "@/lib/storage";
import { Avatar, Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { Input } from "@/components/ui/form";
import { FeatureGate } from "@/components/feature-gate";
import { Composer } from "./composer";
import { ReactionButton } from "./post-actions";
import { addComment, createPost, deleteComment, deleteOwnPost, moderatePost, toggleReaction } from "./actions";

export const metadata: Metadata = { title: "Mural" };

export default async function CommunityPage({ params }: PageProps<"/a/[slug]/community">) {
  const { slug } = await params;
  const ctx = await getAcademyContext(slug);
  if (!ctx.features.has("community")) return <FeatureGate slug={slug} feature="Comunidade" />;
  const supabase = await createClient();
  const { data: posts } = await supabase
    .from("posts")
    .select("id, body, created_at, pinned, arena_approved, visibility, author_user_id, media:post_media(id, storage_path, position), comments:post_comments(id, body, created_at, author_user_id, deleted_at), reactions:post_reactions(user_id)")
    .eq("academy_id", ctx.academy.id)
    .order("pinned", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(30);

  const list = posts ?? [];
  const authors = await profileNames(supabase, [ctx.user.id, ...list.flatMap((p) => [p.author_user_id, ...p.comments.map((c) => c.author_user_id)])]);
  const media = await signPaths(supabase, BUCKETS.community, list.flatMap((p) => p.media.map((m) => m.storage_path)));
  const loc = { locale: ctx.academy.locale, timezone: ctx.academy.timezone };
  const canPost = ctx.isStaff || ctx.academy.settings === null || (ctx.academy.settings as Record<string, unknown>)?.community_members_can_post !== false;

  return (
    <div className="animate-rise">
      {ctx.isStaff && <SectionTabs tabs={sectionTabs(ctx, "community")} active={`/a/${slug}/community`} />}
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Mural" description="A rede social privada da academia. Só membros veem o que é publicado aqui." />
      {canPost ? (
        <Composer
          academyId={ctx.academy.id}
          userId={ctx.user.id}
          userName={authors.get(ctx.user.id)?.name ?? "Você"}
          isStaff={ctx.isStaff}
          publish={createPost.bind(null, slug)}
        />
      ) : (
        <Card className="p-4 text-sm text-muted">Nesta academia apenas a equipe publica no mural. Você pode comentar e reagir.</Card>
      )}

      <div className="mt-6 space-y-4">
        {list.length === 0 && (
          <Card><EmptyState icon={<MessagesSquare className="size-5" />} title="Nenhuma publicação ainda" description="Seja o primeiro a compartilhar algo com a equipe." /></Card>
        )}
        {list.map((p) => {
          const author = authors.get(p.author_user_id);
          const comments = p.comments.filter((c) => !c.deleted_at).sort((a, b) => a.created_at.localeCompare(b.created_at));
          const images = [...p.media].sort((a, b) => a.position - b.position);
          const mine = p.author_user_id === ctx.user.id;
          return (
            <Card key={p.id} className="overflow-hidden">
              <div className="flex items-start gap-3 p-4">
                <Avatar name={author?.name ?? "Membro"} size={40} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold">{author?.name ?? "Membro"}</span>
                    {p.pinned && <Badge tone="primary"><Pin className="size-3" /> Fixado</Badge>}
                    {p.visibility === "staff" && <Badge tone="warning">Somente equipe</Badge>}
                    {p.arena_approved && ctx.isStaff && <Badge tone="gold"><Tv className="size-3" /> No telão</Badge>}
                  </div>
                  <div className="text-xs text-muted">{formatDateTime(p.created_at, loc)}</div>
                </div>
                {(ctx.isStaff || mine) && (
                  <details className="relative">
                    <summary className="list-none rounded-lg p-1.5 text-muted hover:bg-surface-2" aria-label="Opções"><MoreHorizontal className="size-4" /></summary>
                    <div className="absolute right-0 z-10 mt-1 w-56 space-y-1 rounded-xl border border-line bg-surface p-1.5 shadow-card">
                      {ctx.isStaff && (
                        <>
                          <MenuAction action={moderatePost.bind(null, slug)} postId={p.id} op={p.pinned ? "unpin" : "pin"} label={p.pinned ? "Desafixar" : "Fixar no topo"} />
                          {images.length > 0 && (
                            <MenuAction action={moderatePost.bind(null, slug)} postId={p.id} op={p.arena_approved ? "unapprove" : "approve"} label={p.arena_approved ? "Remover do telão" : "Aprovar fotos para o telão"} />
                          )}
                          {!mine && <MenuAction action={moderatePost.bind(null, slug)} postId={p.id} op="hide" label="Ocultar publicação" danger />}
                        </>
                      )}
                      {mine && (
                        <ActionForm action={deleteOwnPost.bind(null, slug)} hidden={{ post_id: p.id }} submitLabel="Excluir publicação" submitVariant="ghost" submitSize="sm" className="[&_button]:w-full [&_button]:justify-start [&_button]:text-danger" />
                      )}
                    </div>
                  </details>
                )}
              </div>
              {p.body && <p className="px-4 pb-3 text-sm whitespace-pre-line">{p.body}</p>}
              {images.length > 0 && (
                <div className={`grid gap-0.5 ${images.length === 1 ? "grid-cols-1" : "grid-cols-2"}`}>
                  {images.map((m) => {
                    const url = media.get(m.storage_path);
                    return url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={m.id} src={url} alt="" loading="lazy" className={`w-full bg-surface-2 object-cover ${images.length === 1 ? "max-h-[32rem]" : "aspect-square"}`} />
                    ) : null;
                  })}
                </div>
              )}
              <div className="flex items-center gap-2 border-t border-line px-3 py-1.5">
                <ReactionButton count={p.reactions.length} mine={p.reactions.some((r) => r.user_id === ctx.user.id)} toggle={toggleReaction.bind(null, slug, p.id)} />
                <span className="text-xs text-muted">{comments.length > 0 && `${comments.length} comentário${comments.length > 1 ? "s" : ""}`}</span>
              </div>
              {comments.length > 0 && (
                <ul className="space-y-2.5 border-t border-line bg-surface-2/40 px-4 py-3">
                  {comments.map((c) => (
                    <li key={c.id} className="group flex gap-2.5 text-sm">
                      <Avatar name={authors.get(c.author_user_id)?.name ?? "Membro"} size={28} />
                      <div className="min-w-0 flex-1 rounded-xl bg-surface px-3 py-2">
                        <div className="text-xs font-semibold">{authors.get(c.author_user_id)?.name ?? "Membro"} <span className="font-normal text-subtle">· {formatDateTime(c.created_at, loc)}</span></div>
                        <p className="whitespace-pre-line">{c.body}</p>
                      </div>
                      {(c.author_user_id === ctx.user.id || ctx.isStaff) && (
                        <ActionForm action={deleteComment.bind(null, slug)} hidden={{ comment_id: c.id }} submitLabel="×" submitVariant="ghost" submitSize="sm" className="opacity-0 transition group-hover:opacity-100" />
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="border-t border-line px-4 py-2.5">
                <ActionForm action={addComment.bind(null, slug, p.id)} submitLabel="Enviar" submitSize="sm" submitVariant="ghost" inline>
                  <Input name="body" placeholder="Escreva um comentário…" className="h-9 flex-1" maxLength={2000} required />
                </ActionForm>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
    </div>
  );
}

function MenuAction({ action, postId, op, label, danger }: { action: Parameters<typeof ActionForm>[0]["action"]; postId: string; op: string; label: string; danger?: boolean }) {
  return (
    <ActionForm
      action={action}
      hidden={{ post_id: postId, op }}
      submitLabel={label}
      submitVariant="ghost"
      submitSize="sm"
      className={`space-y-0 [&_button]:w-full [&_button]:justify-start ${danger ? "[&_button]:text-danger" : ""}`}
    />
  );
}
