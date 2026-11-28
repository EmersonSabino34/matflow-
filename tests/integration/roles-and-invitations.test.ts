import { beforeAll, describe, expect, it } from "vitest";
import { addStudent, createAcademy, createUser, inviteAndAccept, type TestUser } from "./helpers";

describe("roles, invitations and family access", () => {
  let owner: TestUser;
  let instructor: TestUser;
  let studentUser: TestUser;
  let guardian: TestUser;
  let outsider: TestUser;
  let academy: { id: string; slug: string };
  let adultStudent: string;
  let kid: string;
  let otherKid: string;

  beforeAll(async () => {
    owner = await createUser("owner");
    instructor = await createUser("instructor");
    studentUser = await createUser("student");
    guardian = await createUser("guardian", "Mãe Responsável");
    outsider = await createUser("outsider");
    academy = await createAcademy(owner);

    adultStudent = await addStudent(owner, academy.id, "Aluno Adulto", { email: studentUser.email });
    kid = await addStudent(owner, academy.id, "Criança Um", { birth_date: "2016-03-01" });
    otherKid = await addStudent(owner, academy.id, "Criança Dois", { birth_date: "2017-04-02" });

    await inviteAndAccept(owner, academy.id, instructor, ["instructor"]);
    await inviteAndAccept(owner, academy.id, studentUser, ["student"], adultStudent);
    await owner.client.from("student_guardians").insert({
      academy_id: academy.id, student_id: kid, name: "Mãe Responsável", email: guardian.email,
    });
    await inviteAndAccept(owner, academy.id, guardian, ["guardian"], kid);
  });

  it("accepting an invitation links the student record to the account", async () => {
    const { data } = await studentUser.client.from("students").select("id, full_name").eq("academy_id", academy.id);
    expect(data).toEqual([{ id: adultStudent, full_name: "Aluno Adulto" }]);
  });

  it("a student sees only their own record", async () => {
    const { data } = await studentUser.client.from("students").select("id").in("id", [kid, otherKid]);
    expect(data).toEqual([]);
  });

  it("a guardian sees only their own children", async () => {
    const { data } = await guardian.client.from("students").select("id").eq("academy_id", academy.id);
    expect(data?.map((r) => r.id)).toEqual([kid]);
  });

  it("students and guardians cannot manage the academy", async () => {
    const cls = await studentUser.client.from("classes").insert({ academy_id: academy.id, name: "Turma falsa" });
    expect(cls.error).not.toBeNull();
    const st = await guardian.client.from("students").insert({ academy_id: academy.id, full_name: "Outro" });
    expect(st.error).not.toBeNull();
    const inv = await studentUser.client.rpc("create_invitation", { p_academy: academy.id, p_email: "x@y.com", p_roles: ["admin"] });
    expect(inv.error?.message).toMatch(/forbidden/);
  });

  it("instructors can invite students but not admins", async () => {
    const ok = await instructor.client.rpc("create_invitation", { p_academy: academy.id, p_email: "new@x.com", p_roles: ["student"] });
    expect(ok.error).toBeNull();
    const denied = await instructor.client.rpc("create_invitation", { p_academy: academy.id, p_email: "boss@x.com", p_roles: ["admin"] });
    expect(denied.error?.message).toMatch(/forbidden/);
  });

  it("instructors cannot change classes configuration (manager only)", async () => {
    const res = await instructor.client.from("classes").insert({ academy_id: academy.id, name: "Turma do professor" });
    expect(res.error).not.toBeNull();
  });

  it("staff notes are invisible to the student", async () => {
    await instructor.client.from("student_notes").insert({
      academy_id: academy.id, student_id: adultStudent, author_user_id: instructor.id, body: "Observação privada",
    });
    const { data: forStudent } = await studentUser.client.from("student_notes").select("id").eq("student_id", adultStudent);
    expect(forStudent).toEqual([]);
    const { data: forStaff } = await owner.client.from("student_notes").select("body").eq("student_id", adultStudent);
    expect(forStaff?.[0]?.body).toBe("Observação privada");
  });

  it("an invitation cannot be accepted by a different email", async () => {
    const { data: token } = await owner.client.rpc("create_invitation", { p_academy: academy.id, p_email: "someone@else.com", p_roles: ["student"] });
    const res = await outsider.client.rpc("accept_invitation", { p_token: token as string });
    expect(res.error?.message).toMatch(/invitation_email_mismatch/);
  });

  it("an invitation cannot be reused", async () => {
    const extra = await createUser("reuse");
    const token = await inviteAndAccept(owner, academy.id, extra, ["student"]);
    const res = await extra.client.rpc("accept_invitation", { p_token: token });
    expect(res.error?.message).toMatch(/invitation_invalid/);
  });

  it("staff cannot link a student to an arbitrary account directly", async () => {
    const res = await owner.client.from("students").update({ user_id: outsider.id }).eq("id", otherKid);
    expect(res.error?.message).toMatch(/user_link_via_invitation_only/);
  });

  it("the last owner cannot be demoted", async () => {
    const { data: m } = await owner.client.from("memberships").select("id").eq("academy_id", academy.id).eq("user_id", owner.id).single();
    const res = await owner.client.rpc("set_member_roles", { p_membership: m!.id, p_roles: ["admin"] });
    expect(res.error?.message).toMatch(/last_owner/);
  });

  it("only owners can grant the owner role", async () => {
    const admin = await createUser("admin");
    await inviteAndAccept(owner, academy.id, admin, ["admin"]);
    const { data: im } = await owner.client.from("memberships").select("id").eq("academy_id", academy.id).eq("user_id", instructor.id).single();
    const res = await admin.client.rpc("set_member_roles", { p_membership: im!.id, p_roles: ["owner"] });
    expect(res.error?.message).toMatch(/only_owner_can_change_owner/);
  });

  it("consent ledger is append-only and the latest entry wins", async () => {
    const grant = await guardian.client.from("consents").insert({
      academy_id: academy.id, student_id: kid, type: "arena_display", granted: true,
      granted_by_user_id: guardian.id, granted_by_name: "Mãe Responsável",
    });
    expect(grant.error).toBeNull();
    const revoke = await guardian.client.from("consents").insert({
      academy_id: academy.id, student_id: kid, type: "arena_display", granted: false,
      granted_by_user_id: guardian.id, granted_by_name: "Mãe Responsável",
    });
    expect(revoke.error).toBeNull();
    const { data } = await guardian.client.from("current_consents").select("granted").eq("student_id", kid).eq("type", "arena_display").single();
    expect(data?.granted).toBe(false);

    const del = await guardian.client.from("consents").delete().eq("student_id", kid).select();
    expect(del.data ?? []).toEqual([]);
    // A guardian cannot record consent for someone else's child.
    const foreign = await guardian.client.from("consents").insert({
      academy_id: academy.id, student_id: otherKid, type: "image", granted: true,
      granted_by_user_id: guardian.id, granted_by_name: "Mãe Responsável",
    });
    expect(foreign.error).not.toBeNull();
  });

  it("peers only see birthdays of students who consented to community visibility", async () => {
    await owner.client.from("students").update({ birth_date: "1990-01-15" }).eq("id", adultStudent);
    const asStudent = await studentUser.client.rpc("academy_birthdays", { p_academy: academy.id, p_days: 366 });
    expect(asStudent.error).toBeNull();
    expect(asStudent.data?.find((b) => b.student_id === kid)).toBeUndefined();
    expect(asStudent.data?.every((b) => b.turning === null)).toBe(true);

    const asOwner = await owner.client.rpc("academy_birthdays", { p_academy: academy.id, p_days: 366 });
    expect(asOwner.data?.map((b) => b.student_id)).toEqual(expect.arrayContaining([kid, otherKid, adultStudent]));
  });
});
