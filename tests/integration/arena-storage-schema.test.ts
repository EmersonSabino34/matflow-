import { beforeAll, describe, expect, it } from "vitest";
import { addStudent, adminClient, anonClient, createAcademy, createUser, inviteAndAccept, withPg, type TestUser } from "./helpers";

describe("MATFLOW Arena pairing and device auth", () => {
  let owner: TestUser;
  let otherOwner: TestUser;
  let student: TestUser;
  let academy: { id: string };
  let otherAcademy: { id: string };

  beforeAll(async () => {
    owner = await createUser("ar-owner");
    otherOwner = await createUser("ar-other");
    student = await createUser("ar-student");
    academy = await createAcademy(owner);
    otherAcademy = await createAcademy(otherOwner);
    await inviteAndAccept(owner, academy.id, student, ["student"]);
  });

  it("device functions are not callable with the public key", async () => {
    const res = await anonClient().rpc("arena_start_pairing");
    expect(res.error).not.toBeNull();
    const res2 = await student.client.rpc("arena_start_pairing");
    expect(res2.error).not.toBeNull();
  });

  it("pairs a display end to end and authenticates it by token", async () => {
    const admin = adminClient();
    const { data: pairing } = await admin.rpc("arena_start_pairing");
    const { code, secret } = pairing![0];
    expect(code).toMatch(/^[A-Z2-9]{6}$/);

    const pending = await admin.rpc("arena_pairing_status", { p_code: code, p_secret: secret });
    expect(pending.data?.[0].status).toBe("pending");

    // A student or another academy's owner cannot claim it into this academy.
    const studentClaim = await student.client.rpc("arena_claim_pairing", { p_code: code, p_academy: academy.id, p_name: "TV" });
    expect(studentClaim.error?.message).toMatch(/forbidden/);
    const crossClaim = await otherOwner.client.rpc("arena_claim_pairing", { p_code: code, p_academy: academy.id, p_name: "TV" });
    expect(crossClaim.error?.message).toMatch(/forbidden/);

    const claim = await owner.client.rpc("arena_claim_pairing", { p_code: code.toLowerCase(), p_academy: academy.id, p_name: "TV do tatame" });
    expect(claim.error).toBeNull();

    const paired = await admin.rpc("arena_pairing_status", { p_code: code, p_secret: secret });
    expect(paired.data?.[0]).toMatchObject({ status: "paired", display_id: claim.data });
    const wrongSecret = await admin.rpc("arena_pairing_status", { p_code: code, p_secret: "nope" });
    expect(wrongSecret.data?.[0].status).toBe("invalid");

    const auth = await admin.rpc("arena_display_auth", { p_token: secret });
    expect(auth.data?.[0]).toMatchObject({ display_id: claim.data, academy_id: academy.id });

    // Claimed codes cannot be reused.
    const reuse = await otherOwner.client.rpc("arena_claim_pairing", { p_code: code, p_academy: otherAcademy.id, p_name: "TV" });
    expect(reuse.error?.message).toMatch(/pairing_code_invalid/);

    // Remote control: managers only, validated commands.
    const cmd = await owner.client.rpc("arena_send_command", { p_display: claim.data as string, p_command: { type: "next" } });
    expect(cmd.data).toBe(1);
    const bad = await owner.client.rpc("arena_send_command", { p_display: claim.data as string, p_command: { type: "rm -rf" } });
    expect(bad.error?.message).toMatch(/invalid_command/);
    const intruder = await otherOwner.client.rpc("arena_send_command", { p_display: claim.data as string, p_command: { type: "next" } });
    expect(intruder.error?.message).toMatch(/forbidden/);

    // Revocation cuts the device off.
    await owner.client.from("arena_displays").update({ revoked_at: new Date().toISOString() }).eq("id", claim.data as string);
    const revoked = await admin.rpc("arena_display_auth", { p_token: secret });
    expect(revoked.data).toEqual([]);
  });
});

describe("storage isolation", () => {
  let owner: TestUser;
  let otherOwner: TestUser;
  let student: TestUser;
  let academy: { id: string };
  let studentId: string;
  let otherStudentId: string;
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

  beforeAll(async () => {
    owner = await createUser("st-owner");
    otherOwner = await createUser("st-other");
    student = await createUser("st-student");
    academy = await createAcademy(owner);
    await createAcademy(otherOwner);
    studentId = await addStudent(owner, academy.id, "Aluno Foto");
    otherStudentId = await addStudent(owner, academy.id, "Outro Aluno Foto");
    await inviteAndAccept(owner, academy.id, student, ["student"], studentId);
  });

  it("staff upload student photos inside their academy only", async () => {
    const ok = await owner.client.storage.from("student-photos").upload(`${academy.id}/${studentId}/photo.png`, png, { contentType: "image/png" });
    expect(ok.error).toBeNull();
    await owner.client.storage.from("student-photos").upload(`${academy.id}/${otherStudentId}/photo.png`, png, { contentType: "image/png" });
    const intruder = await otherOwner.client.storage.from("student-photos").upload(`${academy.id}/${studentId}/x.png`, png, { contentType: "image/png" });
    expect(intruder.error).not.toBeNull();
  });

  it("students read their own photo but not a classmate's", async () => {
    const own = await student.client.storage.from("student-photos").download(`${academy.id}/${studentId}/photo.png`);
    expect(own.error).toBeNull();
    const other = await student.client.storage.from("student-photos").download(`${academy.id}/${otherStudentId}/photo.png`);
    expect(other.error).not.toBeNull();
  });

  it("community uploads must live under the uploader's own folder", async () => {
    const ok = await student.client.storage.from("community").upload(`${academy.id}/${student.id}/p.png`, png, { contentType: "image/png" });
    expect(ok.error).toBeNull();
    const spoof = await student.client.storage.from("community").upload(`${academy.id}/${owner.id}/p.png`, png, { contentType: "image/png" });
    expect(spoof.error).not.toBeNull();
    const outsider = await otherOwner.client.storage.from("community").download(`${academy.id}/${student.id}/p.png`);
    expect(outsider.error).not.toBeNull();
  });
});

describe("schema-level security invariants", () => {
  it("every table in public has RLS enabled", async () => {
    const tables = await withPg(async (pg) => {
      const { rows } = await pg.query(
        `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
         where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity`,
      );
      return rows.map((r) => r.relname);
    });
    expect(tables).toEqual([]);
  });

  it("anon can execute only the explicitly allowed functions", async () => {
    const fns = await withPg(async (pg) => {
      const { rows } = await pg.query(
        `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'EXECUTE')
         order by 1`,
      );
      return rows.map((r) => r.proname);
    });
    expect(fns).toEqual(["get_invitation", "is_platform_admin", "try_uuid"]);
  });

  it("security definer functions pin their search_path", async () => {
    const fns = await withPg(async (pg) => {
      const { rows } = await pg.query(
        `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
         where n.nspname = 'public' and p.prosecdef
           and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) cfg where cfg like 'search_path=%')`,
      );
      return rows.map((r) => r.proname);
    });
    expect(fns).toEqual([]);
  });

  it("platform-admin RPCs refuse regular users", async () => {
    const user = await createUser("not-admin");
    const res = await user.client.rpc("admin_platform_metrics");
    expect(res.error?.message).toMatch(/forbidden/);
  });
});
