import type { Metadata } from "next";
import { Suspense } from "react";
import { Logo } from "@/components/brand/logo";
import { Card } from "@/components/ui/primitives";
import { requireUser } from "@/lib/auth/dal";
import { publicEnv } from "@/lib/env";
import { OnboardingForm } from "./onboarding-form";

export const metadata: Metadata = { title: "Criar academia" };

export default function OnboardingPage() {
  return (
    <main className="mx-auto max-w-2xl px-5 py-12">
      <Logo className="mb-10" />
      <p className="text-xs font-medium tracking-wider text-primary uppercase">Passo 1 de 2</p>
      <h1 className="mt-1 font-display text-4xl font-bold tracking-wide">Vamos criar sua academia</h1>
      <p className="mt-2 mb-8 text-sm text-muted">
        Leva menos de um minuto. Depois, um guia mostra os próximos passos: turmas, equipe, alunos e telão.
      </p>
      <Card className="p-6">
        <Suspense fallback={<div className="h-96" />}>
          <OnboardingBody />
        </Suspense>
      </Card>
    </main>
  );
}

async function OnboardingBody() {
  await requireUser();
  const timezones = Intl.supportedValuesOf("timeZone");
  return <OnboardingForm timezones={timezones} appHost={new URL(publicEnv.NEXT_PUBLIC_APP_URL).host} />;
}
