import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPlatformAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { FEATURE_LABELS } from "@/lib/billing/plans";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { Checkbox, Field, Input, Textarea } from "@/components/ui/form";
import { updatePlan } from "../actions";

export const metadata: Metadata = { title: "Planos" };

export default async function PlansAdmin() {
  if (!(await isPlatformAdmin())) notFound();
  const supabase = await createClient();
  const { data: plans } = await supabase.from("saas_plans").select("*").order("sort_order");

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader title="Planos SaaS" description="Preços, funcionalidades, limites e ligação com o Stripe. Alterações valem imediatamente." />
      <Card className="p-4 text-xs text-muted">
        Funcionalidades disponíveis: {Object.keys(FEATURE_LABELS).map((k) => <code key={k} className="mr-2">{k}</code>)}
        <br />Limites: <code>max_students</code>, <code>max_units</code>, <code>max_displays</code>, <code>heroes_credits</code> (ausente = ilimitado).
      </Card>
      {(plans ?? []).map((p) => (
        <Card key={p.id}>
          <CardHeader title={`${p.name} (${p.code})`} />
          <CardBody>
            <ActionForm action={updatePlan} hidden={{ id: p.id }} submitLabel="Salvar plano" resetOnSuccess={false}>
              <>
                <div className="grid gap-3 sm:grid-cols-4">
                  <Field label="Nome" name="name" className="sm:col-span-2"><Input name="name" defaultValue={p.name} required /></Field>
                  <Field label="Moeda" name="currency"><Input name="currency" defaultValue={p.currency} maxLength={3} required /></Field>
                  <Field label="Dias de teste" name="trial_days"><Input name="trial_days" type="number" min={0} max={90} defaultValue={p.trial_days} /></Field>
                  <Field label="Preço mensal" name="price_monthly"><Input name="price_monthly" type="number" step="0.01" min={0} defaultValue={p.price_monthly_cents / 100} /></Field>
                  <Field label="Preço anual" name="price_yearly"><Input name="price_yearly" type="number" step="0.01" min={0} defaultValue={p.price_yearly_cents / 100} /></Field>
                  <Field label="Stripe price (mensal)" name="stripe_price_monthly_id"><Input name="stripe_price_monthly_id" defaultValue={p.stripe_price_monthly_id ?? ""} placeholder="price_…" /></Field>
                  <Field label="Stripe price (anual)" name="stripe_price_yearly_id"><Input name="stripe_price_yearly_id" defaultValue={p.stripe_price_yearly_id ?? ""} placeholder="price_…" /></Field>
                  <Field label="Descrição" name="description" className="sm:col-span-4"><Input name="description" defaultValue={p.description} /></Field>
                  <Field label="Funcionalidades (separadas por vírgula)" name="features" className="sm:col-span-2"><Textarea name="features" defaultValue={p.features.join(", ")} /></Field>
                  <Field label="Limites (JSON)" name="limits" className="sm:col-span-2"><Textarea name="limits" defaultValue={JSON.stringify(p.limits)} className="font-mono text-xs" /></Field>
                  <Checkbox name="is_public" defaultChecked={p.is_public} label="Visível na página de preços" className="sm:col-span-4" />
                </div>
              </>
            </ActionForm>
          </CardBody>
        </Card>
      ))}
    </div>
  );
}
