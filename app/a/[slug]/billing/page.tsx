import type { Metadata } from "next";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import { Check, CreditCard, Info } from "lucide-react";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { stripeConfigured } from "@/lib/billing/stripe";
import { FEATURE_LABELS, SUB_STATUS_LABEL } from "@/lib/billing/plans";
import { formatDate, formatMoney } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { openPortal, startCheckout } from "./actions";

export const metadata: Metadata = { title: "Assinatura" };

export default async function BillingPage({ params, searchParams }: PageProps<"/a/[slug]/billing">) {
  const { slug } = await params;
  const { checkout } = await searchParams;
  const ctx = await requireManager(slug);
  const supabase = await createClient();
  const [{ data: sub }, { data: plans }, { count: students }] = await Promise.all([
    supabase.from("academy_subscriptions").select("status, trial_ends_at, current_period_end, billing_interval, cancel_at_period_end, provider_customer_id, plan:saas_plans(id, code, name)").eq("academy_id", ctx.academy.id).maybeSingle(),
    supabase.from("saas_plans").select("*").eq("is_public", true).order("sort_order"),
    supabase.from("students").select("id", { count: "exact", head: true }).eq("academy_id", ctx.academy.id).neq("status", "inactive"),
  ]);
  const configured = stripeConfigured();
  const loc = { locale: ctx.academy.locale, timezone: ctx.academy.timezone };

  return (
    <div className="space-y-6 animate-rise">
      <SectionTabs tabs={sectionTabs(ctx, "settings")} active={`/a/${slug}/billing`} />
      <PageHeader title="Assinatura MATFLOW" description="Planos mensais ou anuais. Cancele quando quiser." />

      {checkout === "success" && <Card className="border-success/30 p-4 text-sm text-success">Pagamento recebido! A assinatura é ativada assim que o Stripe confirmar (alguns segundos).</Card>}
      {checkout === "cancelled" && <Card className="p-4 text-sm text-muted">Pagamento cancelado. Nenhuma cobrança foi feita.</Card>}

      <Card>
        <CardHeader title="Situação atual" />
        <CardBody className="flex flex-wrap items-center gap-6 text-sm">
          <div>
            <div className="text-xs text-muted">Plano</div>
            <div className="font-semibold">{sub?.plan?.name ?? "—"}</div>
          </div>
          <div>
            <div className="text-xs text-muted">Status</div>
            <Badge tone={sub?.status === "active" ? "success" : sub?.status === "trialing" ? "gold" : "danger"}>{SUB_STATUS_LABEL[sub?.status ?? ""] ?? "—"}</Badge>
          </div>
          {sub?.status === "trialing" && sub.trial_ends_at && (
            <div><div className="text-xs text-muted">Teste até</div><div>{formatDate(sub.trial_ends_at, loc)}</div></div>
          )}
          {sub?.current_period_end && (
            <div><div className="text-xs text-muted">{sub.cancel_at_period_end ? "Encerra em" : "Próxima renovação"}</div><div>{formatDate(sub.current_period_end, loc)}</div></div>
          )}
          <div><div className="text-xs text-muted">Alunos ativos</div><div>{students ?? 0}</div></div>
          {sub?.provider_customer_id && ctx.isOwner && configured && (
            <ActionForm action={openPortal.bind(null, slug)} submitLabel={<><CreditCard className="size-4" /> Gerenciar pagamento e faturas</>} submitVariant="secondary" submitSize="sm" className="ml-auto" />
          )}
        </CardBody>
      </Card>

      {!configured && (
        <Card className="flex gap-3 border-warning/30 p-4 text-sm">
          <Info className="mt-0.5 size-4 shrink-0 text-warning" />
          <div>
            <strong>Pagamentos ainda não configurados nesta instalação.</strong> O administrador da plataforma precisa definir <code>STRIPE_SECRET_KEY</code> e <code>STRIPE_WEBHOOK_SECRET</code> e ligar cada plano a um preço no Stripe. Até lá, a academia continua no período de teste.
          </div>
        </Card>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        {(plans ?? []).map((p) => {
          const current = sub?.plan?.id === p.id && sub?.status === "active";
          const limits = (p.limits ?? {}) as Record<string, number | undefined>;
          return (
            <Card key={p.id} className={`flex flex-col p-6 ${p.code === "pro" ? "ring-2 ring-primary" : ""}`}>
              <div className="flex items-center justify-between">
                <h2 className="font-display text-2xl font-bold tracking-wide">{p.name}</h2>
                {current && <Badge tone="success">Plano atual</Badge>}
              </div>
              <p className="mt-1 text-sm text-muted">{p.description}</p>
              <div className="mt-4">
                <span className="font-display text-4xl font-bold">{formatMoney(p.price_monthly_cents, p.currency, ctx.academy.locale)}</span>
                <span className="text-sm text-muted">/mês</span>
                <div className="text-xs text-muted">ou {formatMoney(p.price_yearly_cents, p.currency, ctx.academy.locale)}/ano</div>
              </div>
              <ul className="mt-5 flex-1 space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2"><Check className="mt-0.5 size-4 shrink-0 text-success" />{FEATURE_LABELS[f] ?? f}</li>
                ))}
                <li className="flex gap-2 text-muted"><Check className="mt-0.5 size-4 shrink-0 opacity-0" />{limits.max_students ? `Até ${limits.max_students} alunos ativos` : "Alunos ilimitados"}</li>
              </ul>
              {ctx.isOwner && !current && (
                <div className="mt-6 grid grid-cols-2 gap-2">
                  {(["month", "year"] as const).map((interval) => (
                    <ActionForm key={interval} action={startCheckout.bind(null, slug)} hidden={{ plan_id: p.id, interval }} submitLabel={interval === "month" ? "Mensal" : "Anual"} submitVariant={interval === "year" ? "primary" : "secondary"} submitSize="sm" className="[&_button]:w-full" />
                  ))}
                </div>
              )}
              {!ctx.isOwner && <p className="mt-6 text-xs text-subtle">Apenas proprietários alteram a assinatura.</p>}
            </Card>
          );
        })}
      </div>
    </div>
  );
}
