import { Suspense } from "react";
import Link from "next/link";
import { AlertTriangle, Sparkles } from "lucide-react";
import { Sidebar, SidebarSkeleton } from "@/components/app-shell/sidebar";
import { getAcademyContext } from "@/lib/auth/dal";
import { buildNav } from "@/lib/nav";
import { brandingUrl } from "@/lib/storage";
import { createClient } from "@/lib/supabase/server";

const ROLE_LABEL: Record<string, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  instructor: "Professor",
  student: "Aluno",
  guardian: "Responsável",
};

export default function TenantLayout({ children, params }: LayoutProps<"/a/[slug]">) {
  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[264px_minmax(0,1fr)]">
      <Suspense fallback={<SidebarSkeleton />}>
        <Shell params={params} />
      </Suspense>
      <div className="min-w-0">
        <Suspense fallback={null}>
          <Banners params={params} />
        </Suspense>
        <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-8 sm:py-8">{children}</main>
      </div>
    </div>
  );
}

async function Shell({ params }: { params: LayoutProps<"/a/[slug]">["params"] }) {
  const { slug } = await params;
  const ctx = await getAcademyContext(slug);
  const supabase = await createClient();
  const [{ data: profile }, { count: unread }] = await Promise.all([
    supabase.from("profiles").select("full_name, display_name").eq("id", ctx.user.id).maybeSingle(),
    supabase.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", ctx.user.id).is("read_at", null),
  ]);
  const name = profile?.display_name || profile?.full_name || ctx.user.email || "Usuário";

  return (
    <>
      {/* Brand colours are validated hex values (DB check constraint). */}
      <style>{`:root{--academy-primary:${ctx.academy.brand_primary};--academy-accent:${ctx.academy.brand_accent}}`}</style>
      <Sidebar
        sections={buildNav(ctx)}
        academy={{ name: ctx.academy.name, logoUrl: brandingUrl(ctx.academy.logo_path) }}
        userName={name}
        roleLabel={ctx.roles.map((r) => ROLE_LABEL[r]).join(" · ")}
        unread={unread ?? 0}
      />
    </>
  );
}

async function Banners({ params }: { params: LayoutProps<"/a/[slug]">["params"] }) {
  const { slug } = await params;
  const ctx = await getAcademyContext(slug);
  if (ctx.academy.status === "suspended") {
    return (
      <div className="flex items-center gap-2 bg-danger px-4 py-2 text-sm text-white sm:px-8">
        <AlertTriangle className="size-4" /> Esta academia está suspensa. Apenas proprietários têm acesso.{" "}
        <Link href={`/a/${slug}/billing`} className="underline">Ver assinatura</Link>
      </div>
    );
  }
  if (!ctx.isManager) return null;
  const supabase = await createClient();
  const { data: sub } = await supabase
    .from("academy_subscriptions")
    .select("status, trial_ends_at")
    .eq("academy_id", ctx.academy.id)
    .maybeSingle();
  if (sub?.status !== "trialing" || !sub.trial_ends_at) return null;
  const days = Math.ceil((new Date(sub.trial_ends_at).getTime() - Date.now()) / 86_400_000);
  return (
    <div className="flex items-center gap-2 border-b border-gold-400/30 bg-gold-400/10 px-4 py-2 text-sm sm:px-8">
      <Sparkles className="size-4 text-gold-500" />
      {days > 0 ? (
        <span>
          Teste gratuito: <strong>{days} {days === 1 ? "dia restante" : "dias restantes"}</strong>.
        </span>
      ) : (
        <span>
          <strong>O teste gratuito terminou.</strong> Os recursos do plano foram pausados.
        </span>
      )}
      <Link href={`/a/${slug}/billing`} className="ml-auto font-medium text-gold-600 hover:underline dark:text-gold-300">
        Escolher plano →
      </Link>
    </div>
  );
}
