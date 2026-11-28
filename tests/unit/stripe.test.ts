import { describe, expect, it } from "vitest";
import Stripe from "stripe";
import { mapStripeStatus, periodEnd } from "@/lib/billing/stripe";

describe("Stripe integration helpers", () => {
  it("maps subscription statuses", () => {
    expect(mapStripeStatus("active")).toBe("active");
    expect(mapStripeStatus("trialing")).toBe("trialing");
    expect(mapStripeStatus("unpaid")).toBe("past_due");
    expect(mapStripeStatus("incomplete_expired")).toBe("canceled");
    expect(mapStripeStatus("paused")).toBe("canceled");
  });

  it("reads current_period_end from items (new API) or the subscription (legacy)", () => {
    const fromItem = { items: { data: [{ current_period_end: 1_800_000_000 }] } } as unknown as Stripe.Subscription;
    expect(periodEnd(fromItem)).toBe(new Date(1_800_000_000 * 1000).toISOString());
    const legacy = { current_period_end: 1_700_000_000, items: { data: [] } } as unknown as Stripe.Subscription;
    expect(periodEnd(legacy)).toBe(new Date(1_700_000_000 * 1000).toISOString());
  });

  it("verifies webhook signatures and rejects tampering", () => {
    const stripe = new Stripe("sk_test_dummy");
    const secret = "whsec_test_secret";
    const payload = JSON.stringify({ id: "evt_1", object: "event", type: "customer.subscription.updated", data: { object: {} } });
    const header = stripe.webhooks.generateTestHeaderString({ payload, secret });
    expect(stripe.webhooks.constructEvent(payload, header, secret).id).toBe("evt_1");
    expect(() => stripe.webhooks.constructEvent(payload.replace("evt_1", "evt_2"), header, secret)).toThrow();
    expect(() => stripe.webhooks.constructEvent(payload, header, "whsec_other")).toThrow();
  });
});
