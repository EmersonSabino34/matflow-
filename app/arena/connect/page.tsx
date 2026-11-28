import { Suspense } from "react";
import Link from "next/link";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { ArrowRight, Tv } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { Card, Skeleton } from "@/components/ui/primitives";
import { getSessionUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Conectar telão", robots: { index: false } };

/** Landing for the QR shown on an unpaired TV: pick the academy, then confirm. */
export default function ConnectPage({ searchParams }: PageProps<"/arena/connect">) {
  return (
    <main className="mx-auto max-w-md px-5 py-12">
      <Logo className="mb-10" />
      <Suspense fallback={<Skeleton className="h-48 rounded-2xl" />}>
        <ConnectBody searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function ConnectBody({ searchParams }: { searchParams: PageProps<"/arena/connect">["searchParams"] }) {
  const { code } = await searchParams;
  const safeCode = typeof code === "string" && /^[A-Za-z0-9]{6}$/.test(code) ? code.toUpperCase() : "";
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(`/arena/connect?code=${safeCode}`)}`);

  const supabase = await createClient();
  const { data } = await supabase.from("memberships").select("roles, academy:academies(name, slug)").eq("user_id", user.id).eq("status", "active");
  const managed = (data ?? []).filter((m) => m.academy && m.roles.some((r) => r === "owner" || r === "admin"));

  if (managed.length === 1) redirect(`/a/${managed[0].academy!.slug}/arena?code=${safeCode}`);

  return (
    <div className="animate-rise">
      <Tv className="size-10 text-primary" />
      <h1 className="mt-4 font-display text-4xl font-bold tracking-wide">Conectar telão</h1>
      <p className="mt-1 mb-6 text-sm text-muted">Código <strong className="font-mono text-fg">{safeCode || "—"}</strong>. Escolha a academia:</p>
      {managed.length === 0 ? (
        <Card className="p-5 text-sm text-muted">Apenas proprietários e administradores podem conectar telões.</Card>
      ) : (
        <div className="space-y-2">
          {managed.map((m) => (
            <Link key={m.academy!.slug} href={`/a/${m.academy!.slug}/arena?code=${safeCode}`}>
              <Card className="flex items-center justify-between p-4 hover:border-primary/40">
                <span className="font-medium">{m.academy!.name}</span>
                <ArrowRight className="size-4 text-muted" />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
