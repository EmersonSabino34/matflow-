import type { Metadata } from "next";
import { Check } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { SiteFooter, SiteHeader } from "@/components/marketing/site-header";
import { getPublicPlans } from "@/lib/supabase/public";
import { FEATURE_LABELS } from "@/lib/billing/plans";
import { formatMoney } from "@/lib/format";

export const metadata: Metadata = { title: "Preços", description: "Planos MATFLOW Social, Academy e Pro." };

export default async function PricingPage() {
  const plans = await getPublicPlans();
  return (
    <div className="min-h-dvh bg-ink-950 text-white">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-5 py-20">
        <h1 className="text-center font-display text-6xl font-extrabold tracking-wide">Planos simples, sem surpresas</h1>
        <p className="mt-3 text-center text-ink-400">Comece com um teste gratuito. Mensal ou anual. Cancele quando quiser.</p>
        <div className="mt-14 grid gap-5 lg:grid-cols-3">
          {plans.map((p) => {
            const limits = (p.limits ?? {}) as Record<string, number | undefined>;
            return (
              <div key={p.id} className={`flex flex-col rounded-3xl border p-7 ${p.code === "pro" ? "border-flow-500 bg-flow-500/10" : "border-white/10 bg-white/[0.03]"}`}>
                <h2 className="font-display text-3xl font-bold tracking-wide">{p.name}</h2>
                <p className="mt-1 text-sm text-ink-400">{p.description}</p>
                <div className="mt-6">
                  <span className="font-display text-5xl font-bold">{formatMoney(p.price_monthly_cents, p.currency, "pt-PT")}</span>
                  <span className="text-ink-400">/mês</span>
                  <p className="text-xs text-ink-500">ou {formatMoney(p.price_yearly_cents, p.currency, "pt-PT")}/ano · {p.trial_days} dias grátis</p>
                </div>
                <ul className="mt-6 flex-1 space-y-2.5 text-sm">
                  {p.features.map((f) => (
                    <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" />{FEATURE_LABELS[f] ?? f}</li>
                  ))}
                  <li className="flex gap-2 text-ink-400"><Check className="mt-0.5 size-4 shrink-0 text-ink-600" />{limits.max_students ? `Até ${limits.max_students} alunos ativos` : "Alunos ilimitados"}</li>
                </ul>
                <ButtonLink href="/signup" className="mt-8" variant={p.code === "pro" ? "primary" : "secondary"}>Começar teste</ButtonLink>
              </div>
            );
          })}
        </div>
        <p className="mt-10 text-center text-xs text-ink-500">Preços em euros, sem impostos. Itens marcados com “Fase” estão no roteiro e ainda não estão disponíveis.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
