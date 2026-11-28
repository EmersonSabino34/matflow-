import type { Metadata } from "next";
import { refresh } from "next/cache";
import { Bell } from "lucide-react";
import { getAcademyContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { ok, type ActionState } from "@/lib/actions";
import { Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";

export const metadata: Metadata = { title: "Notificações" };

async function markAllRead(slug: string): Promise<ActionState> {
  "use server";
  const ctx = await getAcademyContext(slug);
  const supabase = await createClient();
  await supabase.rpc("mark_notifications_read", { p_academy: ctx.academy.id });
  refresh();
  return ok();
}

export default async function NotificationsPage({ params }: PageProps<"/a/[slug]/notifications">) {
  const { slug } = await params;
  const ctx = await getAcademyContext(slug);
  const supabase = await createClient();
  const { data } = await supabase
    .from("notifications")
    .select("id, kind, title, body, link, read_at, created_at")
    .eq("user_id", ctx.user.id)
    .eq("academy_id", ctx.academy.id)
    .order("created_at", { ascending: false })
    .limit(100);
  const list = data ?? [];
  const unread = list.filter((n) => !n.read_at).length;

  return (
    <div className="mx-auto max-w-2xl animate-rise">
      <PageHeader
        title="Notificações"
        description={unread ? `${unread} não lida${unread > 1 ? "s" : ""}` : "Tudo em dia."}
        actions={unread > 0 && <ActionForm action={markAllRead.bind(null, slug)} submitLabel="Marcar todas como lidas" submitVariant="secondary" submitSize="sm" />}
      />
      <Card>
        {list.length === 0 ? (
          <EmptyState icon={<Bell className="size-5" />} title="Nenhuma notificação" description="Avisos de aulas canceladas, vagas em eventos e graduações aparecem aqui." />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((n) => (
              <li key={n.id} className="flex gap-3 px-5 py-3.5">
                <span className={`mt-1.5 size-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-ember-500"}`} />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{n.title}</div>
                  {n.body && <p className="text-sm text-muted">{n.body}</p>}
                  <div className="mt-0.5 text-xs text-subtle">{formatDateTime(n.created_at, ctx.academy)}</div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
