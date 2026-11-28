import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { ArrowRight, Building2, Plus, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { Card, PageSkeleton } from "@/components/ui/primitives";
import { isPlatformAdmin, requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { brandingUrl } from "@/lib/storage";

export const metadata: Metadata = { title: "Minhas academias" };

const ROLE_LABEL: Record<string, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  instructor: "Professor",
  student: "Aluno",
  guardian: "Responsável",
};

export default function AppHome() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <div className="mb-10 flex items-center justify-between">
        <Logo />
        <form action="/auth/signout" method="post">
          <button className="text-sm text-muted hover:text-fg">Sair</button>
        </form>
      </div>
      <Suspense fallback={<PageSkeleton />}>
        <AcademyPicker />
      </Suspense>
    </main>
  );
}

async function AcademyPicker() {
  const user = await requireUser();
  const supabase = await createClient();
  const [{ data: memberships }, admin] = await Promise.all([
    supabase
      .from("memberships")
      .select("roles, academy:academies(id, name, slug, logo_path, status)")
      .eq("user_id", user.id)
      .eq("status", "active"),
    isPlatformAdmin(),
  ]);

  const list = (memberships ?? []).filter((m) => m.academy);
  if (list.length === 1 && !admin) redirect(`/a/${list[0].academy!.slug}`);

  return (
    <div className="animate-rise">
      <h1 className="font-display text-4xl font-bold tracking-wide">Suas academias</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Escolha onde deseja entrar.</p>

      {list.length === 0 ? (
        <Card className="p-6">
          <h2 className="font-semibold">Você ainda não faz parte de nenhuma academia</h2>
          <p className="mt-1 text-sm text-muted">
            Se você é aluno ou responsável, peça à sua academia um convite enviado para <strong>{user.email}</strong>.
            Se você é dono ou gestor, crie sua academia agora.
          </p>
          <ButtonLink href="/onboarding" className="mt-5">
            <Plus className="size-4" /> Criar academia
          </ButtonLink>
        </Card>
      ) : (
        <div className="space-y-3">
          {list.map((m) => {
            const a = m.academy!;
            const logo = brandingUrl(a.logo_path);
            return (
              <Link key={a.id} href={`/a/${a.slug}`} className="block">
                <Card className="flex items-center gap-4 p-4 transition hover:border-primary/40">
                  {logo ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={logo} alt="" className="size-12 rounded-xl object-cover" />
                  ) : (
                    <span className="flex size-12 items-center justify-center rounded-xl bg-surface-2 text-muted">
                      <Building2 className="size-5" />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{a.name}</div>
                    <div className="text-sm text-muted">
                      {m.roles.map((r) => ROLE_LABEL[r]).join(" · ")}
                      {a.status === "suspended" && " · Suspensa"}
                    </div>
                  </div>
                  <ArrowRight className="size-4 text-muted" />
                </Card>
              </Link>
            );
          })}
          <Link href="/onboarding" className="flex items-center gap-2 px-1 pt-2 text-sm text-muted hover:text-fg">
            <Plus className="size-4" /> Criar outra academia
          </Link>
        </div>
      )}

      {admin && (
        <Link href="/admin" className="mt-8 flex items-center gap-2 text-sm font-medium text-primary">
          <ShieldCheck className="size-4" /> Painel MATFLOW (superadmin)
        </Link>
      )}
    </div>
  );
}
