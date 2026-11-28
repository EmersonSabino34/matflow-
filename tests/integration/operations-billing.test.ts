import { beforeAll, describe, expect, it } from "vitest";
import type Stripe from "stripe";
import { handleStripeEvent } from "@/lib/billing/stripe";
import { addStudent, adminClient, createAcademy, createLiveSession, createUser, inviteAndAccept, type TestUser } from "./helpers";

describe("operational RPCs", () => {
  let owner: TestUser;
  let instructor: TestUser;
  let student: TestUser;
  let academy: { id: string };
  let studentId: string;

  beforeAll(async () => {
    owner = await createUser("op-owner", "Dona da Academia");
    instructor = await createUser("op-instr", "Professor Teste");
    student = await createUser("op-student");
    academy = await createAcademy(owner);
    await inviteAndAccept(owner, academy.id, instructor, ["instructor"]);
    studentId = await addStudent(owner, academy.id, "Aluno Operações");
    await inviteAndAccept(owner, academy.id, student, ["student"], studentId);
  });

  it("team listing hides e-mails from instructors and refuses students", async () => {
    const asOwner = await owner.client.rpc("team_members", { p_academy: academy.id });
    expect(asOwner.data?.every((m) => typeof m.email === "string")).toBe(true);
    const asInstructor = await instructor.client.rpc("team_members", { p_academy: academy.id });
    expect(asInstructor.data?.every((m) => m.email === null)).toBe(true);
    const asStudent = await student.client.rpc("team_members", { p_academy: academy.id });
    expect(asStudent.error?.message).toMatch(/forbidden/);
  });

  it("cancelling a session notifies enrolled students", async () => {
    const live = await createLiveSession(owner, academy.id, "Turma Notificada");
    await owner.client.from("class_enrollments").insert({ academy_id: academy.id, class_id: live.classId, student_id: studentId });
    const res = await instructor.client.rpc("cancel_session", { p_session: live.sessionId, p_reason: "Feriado" });
    expect(res.error).toBeNull();
    const { data } = await student.client.from("notifications").select("kind, body").eq("kind", "session.cancelled");
    expect(data?.[0]?.body).toMatch(/Feriado/);
  });

  it("rescheduling cancels the original and creates a special session", async () => {
    const live = await createLiveSession(owner, academy.id, "Turma Reagendada");
    const starts = new Date(Date.now() + 2 * 86400_000);
    const ends = new Date(starts.getTime() + 3600_000);
    const res = await owner.client.rpc("reschedule_session", { p_session: live.sessionId, p_starts_at: starts.toISOString(), p_ends_at: ends.toISOString() });
    expect(res.error).toBeNull();
    const { data: original } = await owner.client.from("class_sessions").select("status, cancel_reason").eq("id", live.sessionId).single();
    expect(original).toMatchObject({ status: "cancelled", cancel_reason: "Reagendada" });
    const { data: moved } = await owner.client.from("class_sessions").select("is_special, rescheduled_from").eq("id", res.data as string).single();
    expect(moved?.is_special).toBe(true);
    expect(moved?.rescheduled_from).not.toBeNull();
  });

  it("recording a graduation notifies the family; initial records do not", async () => {
    const { data: modality } = await owner.client.from("modalities").insert({ academy_id: academy.id, name: "BJJ teste", kind: "bjj" }).select("id").single();
    const { data: rank } = await owner.client.from("ranks").insert({ academy_id: academy.id, modality_id: modality!.id, name: "Azul", color_primary: "#1F4FBF", position: 1 }).select("id").single();
    await owner.client.from("promotions").insert({ academy_id: academy.id, student_id: studentId, modality_id: modality!.id, rank_id: rank!.id, is_initial: true });
    const before = await student.client.from("notifications").select("id").eq("kind", "promotion.recorded");
    expect(before.data).toHaveLength(0);
    await instructor.client.from("promotions").insert({ academy_id: academy.id, student_id: studentId, modality_id: modality!.id, rank_id: rank!.id, degree: 1 });
    const after = await student.client.from("notifications").select("title, body").eq("kind", "promotion.recorded");
    expect(after.data?.[0]?.body).toMatch(/Azul · 1º grau/);
    // Readiness is informational and staff-only.
    const ready = await student.client.rpc("graduation_readiness", { p_academy: academy.id });
    expect(ready.error?.message).toMatch(/forbidden/);
  });

  it("a session roster is visible to staff only", async () => {
    const live = await createLiveSession(owner, academy.id, "Roster");
    const ok = await instructor.client.rpc("session_roster", { p_session: live.sessionId });
    expect(ok.error).toBeNull();
    const denied = await student.client.rpc("session_roster", { p_session: live.sessionId });
    expect(denied.error?.message).toMatch(/forbidden/);
  });

  it("dashboard metrics are staff-only and computed from records", async () => {
    const res = await owner.client.rpc("academy_dashboard", { p_academy: academy.id });
    expect(res.data).toMatchObject({ students_active: 1 });
    const denied = await student.client.rpc("academy_dashboard", { p_academy: academy.id });
    expect(denied.error?.message).toMatch(/forbidden/);
  });
});

describe("Stripe webhook processing (idempotent)", () => {
  it("syncs the subscription once per event id", async () => {
    const admin = adminClient();
    const owner = await createUser("bill-owner");
    const academy = await createAcademy(owner);
    const priceId = `price_test${Date.now()}`;
    const { data: plan } = await admin.from("saas_plans").select("id, stripe_price_monthly_id").eq("code", "academy").single();
    await admin.from("saas_plans").update({ stripe_price_monthly_id: priceId }).eq("id", plan!.id);

    try {
      const subscription = {
        id: `sub_${Date.now()}`,
        object: "subscription",
        status: "active",
        customer: "cus_test123",
        cancel_at_period_end: false,
        trial_end: null,
        metadata: { academy_id: academy.id },
        items: { data: [{ price: { id: priceId }, current_period_end: 1_900_000_000 }] },
      } as unknown as Stripe.Subscription;
      const event = { id: `evt_${Date.now()}`, type: "customer.subscription.updated", data: { object: subscription } } as unknown as Stripe.Event;

      const first = await handleStripeEvent(admin, event);
      expect(first.duplicate).toBe(false);
      const { data: sub } = await owner.client.from("academy_subscriptions").select("status, plan_id, billing_interval, provider_customer_id, current_period_end").eq("academy_id", academy.id).single();
      expect(sub).toMatchObject({ status: "active", plan_id: plan!.id, billing_interval: "month", provider_customer_id: "cus_test123" });

      // Replay: ignored, and the ledger shows it processed exactly once.
      await admin.from("academy_subscriptions").update({ status: "past_due" }).eq("academy_id", academy.id);
      const second = await handleStripeEvent(admin, event);
      expect(second.duplicate).toBe(true);
      const { data: after } = await admin.from("academy_subscriptions").select("status").eq("academy_id", academy.id).single();
      expect(after?.status).toBe("past_due");
      const { count } = await admin.from("billing_events").select("id", { count: "exact", head: true }).eq("id", event.id);
      expect(count).toBe(1);

      // The academy features follow the subscription (plan "academy" has no arena).
      await admin.from("academy_subscriptions").update({ status: "active" }).eq("academy_id", academy.id);
      const { data: features } = await owner.client.rpc("academy_features", { p_academy: academy.id });
      expect(features).toContain("classes");
      expect(features).not.toContain("arena");
    } finally {
      await admin.from("saas_plans").update({ stripe_price_monthly_id: plan!.stripe_price_monthly_id }).eq("id", plan!.id);
    }
  });

  it("expired trials lose plan features", async () => {
    const admin = adminClient();
    const owner = await createUser("trial-owner");
    const academy = await createAcademy(owner);
    await admin.from("academy_subscriptions").update({ trial_ends_at: new Date(Date.now() - 1000).toISOString() }).eq("academy_id", academy.id);
    const { data } = await owner.client.rpc("academy_features", { p_academy: academy.id });
    expect(data).toEqual([]);
  });
});
