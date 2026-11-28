import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, handleStripeEvent, stripeConfigured } from "@/lib/billing/stripe";

/** Stripe webhook: signature-verified, idempotent (see lib/billing/stripe.ts). */
export async function POST(request: Request) {
  if (!stripeConfigured()) return Response.json({ error: "not_configured" }, { status: 503 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return Response.json({ error: "missing_signature" }, { status: 400 });

  const payload = await request.text();
  let event;
  try {
    event = getStripe().webhooks.constructEvent(payload, signature, process.env.STRIPE_WEBHOOK_SECRET!);
  } catch {
    return Response.json({ error: "invalid_signature" }, { status: 400 });
  }

  try {
    const result = await handleStripeEvent(createAdminClient(), event);
    return Response.json({ received: true, duplicate: result.duplicate });
  } catch (err) {
    console.error("[stripe] event processing failed", event.id, event.type, err);
    // 500 => Stripe retries with backoff; the ledger keeps the error for reconciliation.
    return Response.json({ error: "processing_failed" }, { status: 500 });
  }
}
