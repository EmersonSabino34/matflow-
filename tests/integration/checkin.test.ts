import { beforeAll, describe, expect, it } from "vitest";
import { addStudent, adminClient, createAcademy, createLiveSession, createUser, inviteAndAccept, withPg, type TestUser } from "./helpers";

describe("attendance and QR check-in", () => {
  let owner: TestUser;
  let student: TestUser;
  let otherOwner: TestUser;
  let academy: { id: string };
  let otherAcademy: { id: string };
  let studentId: string;
  let sessionId: string;
  let classId: string;

  beforeAll(async () => {
    owner = await createUser("ck-owner");
    student = await createUser("ck-student");
    otherOwner = await createUser("ck-other");
    academy = await createAcademy(owner);
    otherAcademy = await createAcademy(otherOwner);
    studentId = await addStudent(owner, academy.id, "Atleta Check-in");
    await inviteAndAccept(owner, academy.id, student, ["student"], studentId);
    ({ sessionId, classId } = await createLiveSession(owner, academy.id));
    await owner.client.from("class_enrollments").insert({ academy_id: academy.id, class_id: classId, student_id: studentId });
  });

  it("a student cannot insert attendance directly", async () => {
    const res = await student.client.from("attendances").insert({
      academy_id: academy.id, session_id: sessionId, student_id: studentId, status: "present", method: "manual", recorded_by: student.id,
    });
    expect(res.error).not.toBeNull();
  });

  it("rejects forged and malformed tokens", async () => {
    const forged = `v1.s.${sessionId}.${Math.floor(Date.now() / 30000)}.${"0".repeat(32)}`;
    const r1 = await student.client.rpc("checkin_with_token", { p_token: forged });
    expect(r1.error?.message).toMatch(/invalid_token/);
    const r2 = await student.client.rpc("checkin_with_token", { p_token: "garbage" });
    expect(r2.error?.message).toMatch(/invalid_token/);
  });

  it("checks in with a valid session token exactly once", async () => {
    const { data: token, error } = await owner.client.rpc("issue_checkin_token", { p_kind: "s", p_ref: sessionId });
    expect(error).toBeNull();
    const first = await student.client.rpc("checkin_with_token", { p_token: token as string });
    expect(first.error).toBeNull();
    expect(first.data).toMatchObject({ result: "ok", attendance_status: "present" });

    const second = await student.client.rpc("checkin_with_token", { p_token: token as string });
    expect(second.data).toMatchObject({ result: "already" });

    const { count } = await owner.client.from("attendances").select("*", { count: "exact", head: true }).eq("session_id", sessionId);
    expect(count).toBe(1);
  });

  it("rejects tokens from a stale time window", async () => {
    // Sign a token for a window 10 minutes ago using the real key (DB-side signer).
    const stale = await withPg(async (pg) => {
      const { rows } = await pg.query(
        "select public.checkin_sign($1, 'a', $1, public.checkin_current_window() - 20) as t",
        [academy.id],
      );
      return rows[0].t as string;
    });
    const res = await student.client.rpc("checkin_with_token", { p_token: stale });
    expect(res.error?.message).toMatch(/expired_token/);
  });

  it("a token of another academy does not work for non-members", async () => {
    const { data: token } = await otherOwner.client.rpc("issue_checkin_token", { p_kind: "a", p_ref: otherAcademy.id });
    const res = await student.client.rpc("checkin_with_token", { p_token: token as string });
    expect(res.error?.message).toMatch(/not_member/);
  });

  it("an academy token picks the enrolled live session", async () => {
    const { sessionId: s2, classId: c2 } = await createLiveSession(owner, academy.id, "Avançado");
    await owner.client.from("class_enrollments").delete().eq("class_id", classId).eq("student_id", studentId);
    await owner.client.from("class_enrollments").insert({ academy_id: academy.id, class_id: c2, student_id: studentId });
    const { data: token } = await owner.client.rpc("issue_checkin_token", { p_kind: "a", p_ref: academy.id });
    const res = await student.client.rpc("checkin_with_token", { p_token: token as string });
    expect(res.data).toMatchObject({ result: "ok", session_id: s2 });
  });

  it("instructor corrections keep a history", async () => {
    const { data: att } = await owner.client.from("attendances").select("id").eq("session_id", sessionId).eq("student_id", studentId).single();
    const upd = await owner.client.from("attendances").update({ status: "excused", justification: "Atestado" }).eq("id", att!.id);
    expect(upd.error).toBeNull();
    const { data: history } = await owner.client.from("attendance_changes").select("old_status, new_status").eq("attendance_id", att!.id).order("changed_at");
    expect(history?.map((h) => [h.old_status, h.new_status])).toEqual([[null, "present"], ["present", "excused"]]);
    // Attendance rows cannot be deleted (corrections are status changes).
    const del = await owner.client.from("attendances").delete().eq("id", att!.id).select();
    expect(del.data ?? []).toEqual([]);
  });

  it("cancelling a session neutralises attendance and closed sessions record absences", async () => {
    const live = await createLiveSession(owner, academy.id, "Kids");
    const absentee = await addStudent(owner, academy.id, "Aluno Faltoso");
    await owner.client.from("class_enrollments").insert({ academy_id: academy.id, class_id: live.classId, student_id: absentee });

    const closed = await owner.client.rpc("close_session", { p_session: live.sessionId, p_mark_absent: true });
    expect(closed.data).toBe(1);
    const { data: absent } = await owner.client.from("attendances").select("status").eq("session_id", live.sessionId).single();
    expect(absent?.status).toBe("absent");

    await owner.client.from("class_sessions").update({ status: "cancelled" }).eq("id", live.sessionId);
    const { data: after } = await owner.client.from("attendances").select("status").eq("session_id", live.sessionId).single();
    expect(after?.status).toBe("cancelled");
  });

  it("student stats count only real presences", async () => {
    const { data, error } = await student.client.rpc("student_stats", { p_student: studentId });
    expect(error).toBeNull();
    // One 'present' (s2). The first session was corrected to 'excused'.
    expect(data).toMatchObject({ total_classes: 1, classes_this_month: 1 });
  });

  it("session generation is idempotent and respects the academy time zone", async () => {
    const { data: cls } = await owner.client.from("classes").insert({ academy_id: academy.id, name: "Semanal" }).select("id").single();
    await owner.client.from("class_schedules").insert({
      academy_id: academy.id, class_id: cls!.id, weekday: 1, start_time: "19:00", end_time: "20:30", valid_from: "2026-03-01",
    });
    // Range covers the DST change in Portugal (29 Mar 2026).
    const first = await owner.client.rpc("generate_class_sessions", { p_academy: academy.id, p_from: "2026-03-23", p_to: "2026-04-05" });
    expect(first.data).toBe(2);
    const again = await owner.client.rpc("generate_class_sessions", { p_academy: academy.id, p_from: "2026-03-23", p_to: "2026-04-05" });
    expect(again.data).toBe(0);
    const { data: sessions } = await owner.client.from("class_sessions").select("starts_at").eq("class_id", cls!.id).order("starts_at");
    // 19:00 Lisbon = 19:00Z in winter (WET) and 18:00Z in summer (WEST).
    expect(sessions?.map((s) => new Date(s.starts_at).toISOString())).toEqual([
      "2026-03-23T19:00:00.000Z",
      "2026-03-30T18:00:00.000Z",
    ]);
  });

  it("academy-wide static QR can be disabled by setting", async () => {
    const { data: token } = await owner.client.rpc("issue_checkin_token", { p_kind: "a", p_ref: academy.id, p_static: true });
    await adminClient().from("academies").update({ settings: { static_qr_enabled: false } }).eq("id", academy.id);
    const res = await student.client.rpc("checkin_with_token", { p_token: token as string });
    expect(res.error?.message).toMatch(/expired_token/);
    await adminClient().from("academies").update({ settings: {} }).eq("id", academy.id);
  });
});
