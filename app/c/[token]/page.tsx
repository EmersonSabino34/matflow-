import { Suspense } from "react";
import type { Metadata } from "next";
import { ShieldAlert } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/primitives";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { parseCheckinToken } from "@/lib/domain/checkin";
import { getMyStudents } from "@/lib/domain/academy-data";
import { BUCKETS, brandingUrl, signPaths } from "@/lib/storage";
import { CheckinClient } from "./checkin-client";

export const metadata: Metadata = { title: "Check-in", robots: { index: false } };

export default function CheckinPage({ params }: PageProps<"/c/[token]">) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col px-5 py-10">
      <Suspense fallback={<div className="space-y-4"><Skeleton className="h-10 w-40" /><Skeleton className="h-14" /></div>}>
        <CheckinBody params={params} />
      </Suspense>
    </main>
  );
}

async function CheckinBody({ params }: { params: PageProps<"/c/[token]">["params"] }) {
  const { token } = await params;
  const user = await requireUser();
  const parsed = parseCheckinToken(decodeURIComponent(token));
  if (!parsed) return <Invalid text="Este QR Code não é um código de check-in MATFLOW válido." />;

  const supabase = await createClient();
  let academyId = parsed.ref;
  if (parsed.kind === "s") {
    const { data: session } = await supabase.from("class_sessions").select("academy_id").eq("id", parsed.ref).maybeSingle();
    if (!session) return <Invalid text="Aula não encontrada ou você não faz parte desta academia." />;
    academyId = session.academy_id;
  }
  const { data: academy } = await supabase.from("academies").select("id, name, slug, logo_path, locale, timezone").eq("id", academyId).maybeSingle();
  if (!academy) return <Invalid text="Você não faz parte desta academia. Peça um convite à equipe." />;

  // People this account can check in: own student profile + children (guardian).
  const people = (await getMyStudents(supabase, user.id, academy.id)).filter((p) => p.status === "active" || p.status === "trial");
  const photos = await signPaths(supabase, BUCKETS.studentPhotos, people.map((p) => p.photo_path));
  const logo = brandingUrl(academy.logo_path);

  return (
    <>
      <div className="mb-10 flex items-center gap-3">
        {logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logo} alt="" className="size-10 rounded-xl object-cover" />
        ) : (
          <Logo />
        )}
        <span className="font-semibold">{academy.name}</span>
      </div>
      {people.length === 0 ? (
        <Invalid text="Sua conta ainda não está ligada a um perfil de aluno ativo nesta academia." slug={academy.slug} />
      ) : (
        <CheckinClient
          token={decodeURIComponent(token)}
          academySlug={academy.slug}
          locale={academy.locale}
          timezone={academy.timezone}
          people={people.map((p) => ({ id: p.id, name: p.display_name ?? p.full_name, photo: p.photo_path ? (photos.get(p.photo_path) ?? null) : null }))}
        />
      )}
    </>
  );
}

function Invalid({ text, slug }: { text: string; slug?: string }) {
  return (
    <div className="mt-10 text-center">
      <ShieldAlert className="mx-auto size-12 text-warning" />
      <h1 className="mt-4 font-display text-3xl font-bold">Não foi possível fazer o check-in</h1>
      <p className="mt-2 text-sm text-muted">{text}</p>
      <ButtonLink href={slug ? `/a/${slug}` : "/app"} variant="secondary" className="mt-6">Voltar</ButtonLink>
    </div>
  );
}
