import { beforeAll, describe, expect, it } from "vitest";
import { addStudent, adminClient, createAcademy, createLiveSession, createUser, type TestUser } from "./helpers";

describe("tenant isolation between academies", () => {
  let ownerA: TestUser;
  let ownerB: TestUser;
  let academyA: { id: string; slug: string };
  let academyB: { id: string; slug: string };
  let studentA: string;
  let sessionA: string;

  beforeAll(async () => {
    ownerA = await createUser("owner-a");
    ownerB = await createUser("owner-b");
    academyA = await createAcademy(ownerA, "Academia A");
    academyB = await createAcademy(ownerB, "Academia B");
    studentA = await addStudent(ownerA, academyA.id, "Aluno da Academia A", { birth_date: "2000-05-10" });
    ({ sessionId: sessionA } = await createLiveSession(ownerA, academyA.id));
  });

  it("bootstraps the academy with owner membership, unit, trial and default playlist", async () => {
    const { data: membership } = await ownerA.client.from("memberships").select("roles").eq("academy_id", academyA.id).single();
    expect(membership?.roles).toEqual(["owner"]);
    const { data: sub } = await ownerA.client.from("academy_subscriptions").select("status, trial_ends_at").eq("academy_id", academyA.id).single();
    expect(sub?.status).toBe("trialing");
    expect(new Date(sub!.trial_ends_at!).getTime()).toBeGreaterThan(Date.now());
    const { count: units } = await ownerA.client.from("units").select("*", { count: "exact", head: true }).eq("academy_id", academyA.id);
    expect(units).toBe(1);
    const { data: playlist } = await ownerA.client.from("arena_playlists").select("id").eq("academy_id", academyA.id).eq("is_default", true);
    expect(playlist).toHaveLength(1);
  });

  it("owner B cannot read academy A or any of its rows", async () => {
    const { data: academies } = await ownerB.client.from("academies").select("id").eq("id", academyA.id);
    expect(academies).toEqual([]);
    const { data: students } = await ownerB.client.from("students").select("id").eq("academy_id", academyA.id);
    expect(students).toEqual([]);
    const { data: sessions } = await ownerB.client.from("class_sessions").select("id").eq("id", sessionA);
    expect(sessions).toEqual([]);
    const { data: memberships } = await ownerB.client.from("memberships").select("id").eq("academy_id", academyA.id);
    expect(memberships).toEqual([]);
  });

  it("owner B cannot write into academy A", async () => {
    const insert = await ownerB.client.from("students").insert({ academy_id: academyA.id, full_name: "Intruso" });
    expect(insert.error).not.toBeNull();

    const update = await ownerB.client.from("students").update({ full_name: "Hacked" }).eq("id", studentA).select();
    expect(update.data ?? []).toEqual([]);

    const academyUpdate = await ownerB.client.from("academies").update({ name: "Hacked" }).eq("id", academyA.id).select();
    expect(academyUpdate.data ?? []).toEqual([]);

    const { data: still } = await ownerA.client.from("students").select("full_name").eq("id", studentA).single();
    expect(still?.full_name).toBe("Aluno da Academia A");
  });

  it("cross-tenant references are rejected even for staff of the target", async () => {
    // Owner B tries to attach their own class to academy A's student via enrollment.
    const { data: clsB } = await ownerB.client.from("classes").insert({ academy_id: academyB.id, name: "Turma B" }).select("id").single();
    const enroll = await ownerB.client.from("class_enrollments").insert({ academy_id: academyB.id, class_id: clsB!.id, student_id: studentA });
    expect(enroll.error).not.toBeNull();
  });

  it("RPCs refuse to operate on another academy", async () => {
    const gen = await ownerB.client.rpc("generate_class_sessions", { p_academy: academyA.id, p_from: "2026-01-01", p_to: "2026-01-07" });
    expect(gen.error?.message).toMatch(/forbidden/);
    const token = await ownerB.client.rpc("issue_checkin_token", { p_kind: "s", p_ref: sessionA });
    expect(token.error?.message).toMatch(/forbidden/);
    const stats = await ownerB.client.rpc("student_stats", { p_student: studentA });
    expect(stats.error?.message).toMatch(/forbidden/);
    const birthdays = await ownerB.client.rpc("academy_birthdays", { p_academy: academyA.id });
    expect(birthdays.error?.message).toMatch(/forbidden/);
  });

  it("users cannot change academy status or slug directly", async () => {
    const res = await ownerA.client.from("academies").update({ status: "active", slug: "renamed-slug" }).eq("id", academyA.id);
    expect(res.error?.message).toMatch(/not allowed/);
  });

  it("suspension hides the academy from members but not from owners", async () => {
    const admin = adminClient();
    const instructor = await createUser("instr-susp");
    const { data: token } = await ownerA.client.rpc("create_invitation", {
      p_academy: academyA.id, p_email: instructor.email, p_roles: ["instructor"],
    });
    await instructor.client.rpc("accept_invitation", { p_token: token as string });
    const before = await instructor.client.from("students").select("id").eq("academy_id", academyA.id);
    expect(before.data?.length).toBeGreaterThan(0);

    await admin.from("academies").update({ status: "suspended" }).eq("id", academyA.id);
    const during = await instructor.client.from("students").select("id").eq("academy_id", academyA.id);
    expect(during.data).toEqual([]);
    const ownerView = await ownerA.client.from("academies").select("status").eq("id", academyA.id).single();
    expect(ownerView.data?.status).toBe("suspended");

    await admin.from("academies").update({ status: "active" }).eq("id", academyA.id);
  });
});
