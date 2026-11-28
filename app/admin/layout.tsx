import Link from "next/link";
import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Logo } from "@/components/brand/logo";
import { PageSkeleton } from "@/components/ui/primitives";
import { isPlatformAdmin, requireUser } from "@/lib/auth/dal";

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-dvh">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-center gap-6 px-5 py-3">
          <Logo size={26} />
          <span className="rounded-full bg-ember-500/15 px-2 py-0.5 text-xs font-semibold text-ember-500">Superadmin</span>
          <nav className="flex gap-4 text-sm text-muted">
            <Link href="/admin" className="hover:text-fg">Visão geral</Link>
            <Link href="/admin/plans" className="hover:text-fg">Planos</Link>
          </nav>
          <Link href="/app" className="ml-auto text-sm text-muted hover:text-fg">Sair do painel</Link>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-5 py-8">
        <Suspense fallback={<PageSkeleton />}>
          <Guard>{children}</Guard>
        </Suspense>
      </main>
    </div>
  );
}

/** Platform admins only; everyone else gets a plain 404 (no hint the panel exists). */
async function Guard({ children }: { children: React.ReactNode }) {
  await requireUser();
  if (!(await isPlatformAdmin())) notFound();
  return <>{children}</>;
}
