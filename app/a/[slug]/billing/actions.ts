"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { fail, type ActionState } from "@/lib/actions";
import { getStripe, stripeConfigured } from "@/lib/billing/stripe";
import { publicEnv } from "@/lib/env";

export async function startCheckout(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  if (!ctx.isOwner) return fail("Apenas proprietários podem alterar a assinatura.");
  if (!stripeConfigured()) return fail("Pagamentos ainda não configurados nesta instalação do MATFLOW.");
  const parsed = z.object({ plan_id: z.uuid(), interval: z.enum(["month", "year"]) }).safeParse({ plan_id: fd.get("plan_id"), interval: fd.get("interval") });
  if (!parsed.success) return fail("Plano inválido.");

  const supabase = await createClient();
  const [{ data: plan }, { data: sub }] = await Promise.all([
    supabase.from("saas_plans").select("id, name, stripe_price_monthly_id, stripe_price_yearly_id").eq("id", parsed.data.plan_id).single(),
    supabase.from("academy_subscriptions").select("provider_customer_id, provider_subscription_id, status").eq("academy_id", ctx.academy.id).maybeSingle(),
  ]);
  const price = parsed.data.interval === "year" ? plan?.stripe_price_yearly_id : plan?.stripe_price_monthly_id;
  if (!plan || !price) return fail("Este plano ainda não está ligado a um preço no Stripe. Contacte o suporte MATFLOW.");

  const stripe = getStripe();
  const base = `${publicEnv.NEXT_PUBLIC_APP_URL}/a/${slug}/billing`;

  // Existing paying customers change plan in the Customer Portal (proration handled by Stripe).
  if (sub?.provider_subscription_id && sub.status !== "canceled" && sub.provider_customer_id) {
    const portal = await stripe.billingPortal.sessions.create({ customer: sub.provider_customer_id, return_url: base });
    redirect(portal.url);
  }

  let url: string | null = null;
  try {
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      line_items: [{ price, quantity: 1 }],
      client_reference_id: ctx.academy.id,
      customer: sub?.provider_customer_id ?? undefined,
      customer_email: sub?.provider_customer_id ? undefined : (ctx.user.email ?? undefined),
      subscription_data: { metadata: { academy_id: ctx.academy.id } },
      metadata: { academy_id: ctx.academy.id },
      allow_promotion_codes: true,
      success_url: `${base}?checkout=success`,
      cancel_url: `${base}?checkout=cancelled`,
    });
    url = session.url;
  } catch (err) {
    console.error("[stripe] checkout failed", err);
    return fail("Não foi possível iniciar o pagamento. Tente novamente em instantes.");
  }
  if (!url) return fail("Não foi possível iniciar o pagamento.");
  redirect(url);
}

export async function openPortal(slug: string): Promise<ActionState> {
  const ctx = await requireManager(slug);
  if (!ctx.isOwner) return fail("Apenas proprietários podem gerenciar a assinatura.");
  if (!stripeConfigured()) return fail("Pagamentos não configurados.");
  const supabase = await createClient();
  const { data: sub } = await supabase.from("academy_subscriptions").select("provider_customer_id").eq("academy_id", ctx.academy.id).maybeSingle();
  if (!sub?.provider_customer_id) return fail("Nenhuma assinatura paga encontrada.");
  let url: string;
  try {
    const portal = await getStripe().billingPortal.sessions.create({ customer: sub.provider_customer_id, return_url: `${publicEnv.NEXT_PUBLIC_APP_URL}/a/${slug}/billing` });
    url = portal.url;
  } catch (err) {
    console.error("[stripe] portal failed", err);
    return fail("Não foi possível abrir o portal de assinatura.");
  }
  redirect(url);
}
