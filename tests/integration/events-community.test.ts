import { beforeAll, describe, expect, it } from "vitest";
import { addStudent, createAcademy, createUser, inviteAndAccept, type TestUser } from "./helpers";

describe("events and community", () => {
  let owner: TestUser;
  let s1: TestUser;
  let s2: TestUser;
  let outsider: TestUser;
  let academy: { id: string };
  let st1: string;
  let st2: string;
  let eventId: string;

  beforeAll(async () => {
    owner = await createUser("ev-owner");
    s1 = await createUser("ev-s1");
    s2 = await createUser("ev-s2");
    outsider = await createUser("ev-out");
    academy = await createAcademy(owner);
    st1 = await addStudent(owner, academy.id, "Primeiro Inscrito");
    st2 = await addStudent(owner, academy.id, "Segundo Inscrito");
    await inviteAndAccept(owner, academy.id, s1, ["student"], st1);
    await inviteAndAccept(owner, academy.id, s2, ["student"], st2);
    const { data } = await owner.client.from("events").insert({
      academy_id: academy.id, title: "Seminário de Guarda", type: "seminar",
      starts_at: new Date(Date.now() + 7 * 86400_000).toISOString(), capacity: 1,
    }).select("id").single();
    eventId = data!.id;
  });

  it("fills capacity, then waitlists", async () => {
    const a = await s1.client.rpc("register_for_event", { p_event: eventId, p_student: st1 });
    expect(a.data).toBe("registered");
    const b = await s2.client.rpc("register_for_event", { p_event: eventId, p_student: st2 });
    expect(b.data).toBe("waitlisted");
  });

  it("a student cannot register someone else", async () => {
    const res = await s1.client.rpc("register_for_event", { p_event: eventId, p_student: st2 });
    expect(res.error?.message).toMatch(/forbidden_student/);
  });

  it("cancelling a confirmed seat promotes the waitlist and notifies", async () => {
    const res = await s1.client.rpc("cancel_event_registration", { p_event: eventId, p_student: st1 });
    expect(res.error).toBeNull();
    const { data: reg } = await s2.client.from("event_registrations").select("status").eq("event_id", eventId).eq("student_id", st2).single();
    expect(reg?.status).toBe("registered");
    const { data: notes } = await s2.client.from("notifications").select("kind");
    expect(notes?.map((n) => n.kind)).toContain("event.waitlist_promoted");
  });

  it("outsiders cannot see the event or register", async () => {
    const { data } = await outsider.client.from("events").select("id").eq("id", eventId);
    expect(data).toEqual([]);
    const res = await outsider.client.rpc("register_for_event", { p_event: eventId, p_student: st1 });
    expect(res.error?.message).toMatch(/event_not_found/);
  });

  it("members post, comment and react; staff-only posts stay hidden", async () => {
    const post = await s1.client.from("posts").insert({ academy_id: academy.id, author_user_id: s1.id, body: "Treino incrível hoje!" }).select("id").single();
    expect(post.error).toBeNull();
    const staffPost = await owner.client.from("posts").insert({ academy_id: academy.id, author_user_id: owner.id, body: "Só equipe", visibility: "staff" }).select("id").single();

    const { data: feed } = await s2.client.from("posts").select("id");
    expect(feed?.map((p) => p.id)).toContain(post.data!.id);
    expect(feed?.map((p) => p.id)).not.toContain(staffPost.data!.id);

    const c = await s2.client.from("post_comments").insert({ academy_id: academy.id, post_id: post.data!.id, author_user_id: s2.id, body: "Oss!" });
    expect(c.error).toBeNull();
    const r = await s2.client.from("post_reactions").insert({ academy_id: academy.id, post_id: post.data!.id, user_id: s2.id });
    expect(r.error).toBeNull();

    const { data: outsiderFeed } = await outsider.client.from("posts").select("id").eq("academy_id", academy.id);
    expect(outsiderFeed).toEqual([]);
  });

  it("only staff can pin or approve posts for the Arena", async () => {
    const { data: post } = await s1.client.from("posts").insert({ academy_id: academy.id, author_user_id: s1.id, body: "Foto da turma" }).select("id").single();
    const selfApprove = await s1.client.from("posts").update({ arena_approved: true }).eq("id", post!.id);
    expect(selfApprove.error?.message).toMatch(/staff_only_fields/);
    const staffApprove = await owner.client.from("posts").update({ arena_approved: true, pinned: true }).eq("id", post!.id);
    expect(staffApprove.error).toBeNull();
    const staffEdit = await owner.client.from("posts").update({ body: "Texto alterado pela equipe" }).eq("id", post!.id);
    expect(staffEdit.error?.message).toMatch(/cannot_edit_others_post/);
  });

  it("members cannot post when the academy disables member posts", async () => {
    await owner.client.from("academies").update({ settings: { community_members_can_post: false } }).eq("id", academy.id);
    const res = await s1.client.from("posts").insert({ academy_id: academy.id, author_user_id: s1.id, body: "Bloqueado" });
    expect(res.error).not.toBeNull();
    await owner.client.from("academies").update({ settings: {} }).eq("id", academy.id);
  });
});
