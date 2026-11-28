import "server-only";
import Stripe from "stripe";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

/**
 * MATFLOW SaaS billing via Stripe (Checkout + Customer Portal + webhooks).
 * Requires STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET; each plan in
 * public.saas_plans must be linked to Stripe Price IDs (set in /admin).
 * Card data never touches MATFLOW servers.
 */
let client: Stripe | null = null;

export function stripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET);
}

export function getStripe(): Stripe {
  if (!process.env.STRIPE_SECRET_KEY) throw new Error("stripe_not_configured");
  client ??= new Stripe(process.env.STRIPE_SECRET_KEY, { maxNetworkRetries: 2, timeout: 15_000, appInfo: { name: "MATFLOW" } });
  return client;
}

type Admin = SupabaseClient<Database>;
type SubStatus = Database["public"]["Enums"]["subscription_status"];

export function mapStripeStatus(status: Stripe.Subscription.Status): SubStatus {
  switch (status) {
    case "trialing":
      return "trialing";
    case "active":
      return "active";
    case "past_due":
    case "unpaid":
      return "past_due";
    case "incomplete":
      return "incomplete";
    case "canceled":
    case "incomplete_expired":
    case "paused":
    default:
      return "canceled";
  }
}

/** current_period_end lives on subscription items in recent API versions. */
export function periodEnd(sub: Stripe.Subscription): string | null {
  const legacy = (sub as unknown as { current_period_end?: number }).current_period_end;
  const item = sub.items?.data?.[0] as (Stripe.SubscriptionItem & { current_period_end?: number }) | undefined;
  const ts = item?.current_period_end ?? legacy;
  return ts ? new Date(ts * 1000).toISOString() : null;
}

async function planForPrice(admin: Admin, priceId: string | undefined) {
  // Strict format check before using the id inside a PostgREST filter expression.
  if (!priceId || !/^price_[A-Za-z0-9]+$/.test(priceId)) return null;
  const { data } = await admin
    .from("saas_plans")
    .select("id, stripe_price_monthly_id, stripe_price_yearly_id")
    .or(`stripe_price_monthly_id.eq.${priceId},stripe_price_yearly_id.eq.${priceId}`)
    .maybeSingle();
  if (!data) return null;
  return { planId: data.id, interval: data.stripe_price_yearly_id === priceId ? ("year" as const) : ("month" as const) };
}

async function syncSubscription(admin: Admin, sub: Stripe.Subscription) {
  const academyId = sub.metadata?.academy_id;
  if (!academyId) throw new Error("subscription_without_academy_metadata");
  const priceId = sub.items?.data?.[0]?.price?.id;
  const plan = await planForPrice(admin, priceId);
  const patch: Database["public"]["Tables"]["academy_subscriptions"]["Update"] = {
    status: mapStripeStatus(sub.status),
    provider: "stripe",
    provider_customer_id: typeof sub.customer === "string" ? sub.customer : sub.customer.id,
    provider_subscription_id: sub.id,
    cancel_at_period_end: sub.cancel_at_period_end,
    current_period_end: periodEnd(sub),
    trial_ends_at: sub.trial_end ? new Date(sub.trial_end * 1000).toISOString() : null,
  };
  if (plan) {
    patch.plan_id = plan.planId;
    patch.billing_interval = plan.interval;
  }
  const { error } = await admin.from("academy_subscriptions").update(patch).eq("academy_id", academyId);
  if (error) throw new Error(`subscription_update_failed: ${error.message}`);
}

/**
 * Idempotent event processing: every event id is recorded once in
 * billing_events; replays of an already-processed event are ignored.
 */
export async function handleStripeEvent(admin: Admin, event: Stripe.Event, fetchSubscription?: (id: string) => Promise<Stripe.Subscription>) {
  const { data: existing } = await admin.from("billing_events").select("processed_at").eq("id", event.id).maybeSingle();
  if (existing?.processed_at) return { duplicate: true };
  if (!existing) {
    const { error } = await admin.from("billing_events").insert({ id: event.id, provider: "stripe", type: event.type, payload: event as unknown as Database["public"]["Tables"]["billing_events"]["Insert"]["payload"] });
    if (error && error.code !== "23505") throw new Error(`ledger_insert_failed: ${error.message}`);
  }

  try {
    switch (event.type) {
      case "checkout.session.completed": {
        const session = event.data.object;
        if (session.mode === "subscription" && session.subscription) {
          const subId = typeof session.subscription === "string" ? session.subscription : session.subscription.id;
          const fetcher = fetchSubscription ?? ((id: string) => getStripe().subscriptions.retrieve(id));
          await syncSubscription(admin, await fetcher(subId));
        }
        break;
      }
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
      case "customer.subscription.paused":
      case "customer.subscription.resumed":
        await syncSubscription(admin, event.data.object);
        break;
      default:
        // Other events are stored in the ledger for reconciliation only.
        break;
    }
    await admin.from("billing_events").update({ processed_at: new Date().toISOString(), error: null }).eq("id", event.id);
    return { duplicate: false };
  } catch (err) {
    await admin.from("billing_events").update({ error: String(err).slice(0, 500) }).eq("id", event.id);
    throw err;
  }
}
