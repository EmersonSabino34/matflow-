import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { MailX } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";
import { Card, Skeleton } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { createClient } from "@/lib/supabase/server";
import { getSessionUser } from "@/lib/auth/dal";
import { ROLE_LABELS } from "@/lib/domain/invitations";
import { dbErrorMessage, fail, type ActionState } from "@/lib/actions";

export const metadata: Metadata = { title: "Convite", robots: { index: false } };

async function accept(token: string): Promise<ActionState> {
  "use server";
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("accept_invitation", { p_token: token });
  if (error || !data) return fail(dbErrorMessage(error));
  redirect(`/a/${data}`);
}

export default function InvitePage({ params }: PageProps<"/invite/[token]">) {
  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-12">
      <Logo className="mb-10" />
      <Suspense fallback={<Skeleton className="h-64 rounded-2xl" />}>
        <InviteBody params={params} />
      </Suspense>
    </main>
  );
}

async function InviteBody({ params }: { params: PageProps<"/invite/[token]">["params"] }) {
  const { token } = await params;
  const supabase = await createClient();
  const [{ data }, user] = await Promise.all([supabase.rpc("get_invitation", { p_token: token }), getSessionUser()]);
  const invite = data?.[0];

  if (!invite || !invite.valid) {
    return (
      <Card className="p-6 text-center">
        <MailX className="mx-auto size-10 text-warning" />
        <h1 className="mt-4 font-display text-3xl font-bold">Convite indisponível</h1>
        <p className="mt-2 text-sm text-muted">Este convite expirou, foi revogado ou já foi utilizado. Peça um novo à academia.</p>
      </Card>
    );
  }

  const next = encodeURIComponent(`/invite/${token}`);
  const emailMatches = user?.email?.toLowerCase() === invite.email.toLowerCase();

  return (
    <Card className="p-6 animate-rise">
      <p className="text-xs font-medium tracking-wider text-primary uppercase">Convite</p>
      <h1 className="mt-1 font-display text-3xl font-bold tracking-wide">{invite.academy_name}</h1>
      <p className="mt-2 text-sm text-muted">
        Você foi convidado como <strong className="text-fg">{invite.roles.map((r) => ROLE_LABELS[r]).join(", ")}</strong>
        {invite.student_name && <> de <strong className="text-fg">{invite.student_name}</strong></>}.
      </p>
      <p className="mt-1 text-xs text-subtle">Convite para {invite.email}</p>

      <div className="mt-6">
        {!user ? (
          <div className="space-y-2">
            <ButtonLink href={`/signup?next=${next}`} className="w-full" size="lg">Criar conta e aceitar</ButtonLink>
            <ButtonLink href={`/login?next=${next}`} variant="secondary" className="w-full">Já tenho conta</ButtonLink>
            <p className="pt-2 text-center text-xs text-subtle">Use o e-mail {invite.email}.</p>
          </div>
        ) : emailMatches ? (
          <ActionForm action={accept.bind(null, token)} submitLabel="Aceitar convite" submitSize="lg" className="[&_button]:w-full" />
        ) : (
          <div className="space-y-3 text-sm">
            <p className="rounded-xl bg-warning/10 p-3 text-warning">Você está conectado como {user.email}, mas o convite é para {invite.email}.</p>
            <form action="/auth/signout" method="post">
              <button className="w-full rounded-xl border border-line py-2.5 font-medium">Sair e entrar com o e-mail correto</button>
            </form>
          </div>
        )}
      </div>
    </Card>
  );
}
