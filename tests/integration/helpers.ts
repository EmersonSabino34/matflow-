import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { Client as PgClient } from "pg";
import { randomUUID } from "node:crypto";
import type { Database } from "@/lib/supabase/database.types";

export type Db = SupabaseClient<Database>;

const url = () => process.env.NEXT_PUBLIC_SUPABASE_URL!;
const publishable = () => process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export function adminClient(): Db {
  return createClient<Database>(url(), process.env.SUPABASE_SECRET_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function anonClient(): Db {
  return createClient<Database>(url(), publishable(), {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/** Unique, readable id for this test run (keeps tests independent of each other). */
export const runId = () => randomUUID().slice(0, 8);

export interface TestUser {
  id: string;
  email: string;
  client: Db;
}

export async function createUser(label: string, fullName = label): Promise<TestUser> {
  const email = `${label}-${runId()}@test.matflow.local`;
  const password = `Pw-${randomUUID()}`;
  const admin = adminClient();
  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  });
  if (error) throw error;
  const client = anonClient();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}

export async function createAcademy(owner: TestUser, name = "Academia Teste") {
  const slug = `t-${runId()}`;
  const { data, error } = await owner.client.rpc("create_academy", {
    p_name: name,
    p_slug: slug,
    p_country: "PT",
    p_timezone: "Europe/Lisbon",
    p_currency: "EUR",
    p_locale: "pt-PT",
  });
  if (error) throw error;
  return { id: data as string, slug };
}

export async function addStudent(owner: TestUser, academyId: string, fullName: string, extra: Record<string, unknown> = {}) {
  const { data, error } = await owner.client
    .from("students")
    .insert({ academy_id: academyId, full_name: fullName, ...extra })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

/** Invites `user` with `roles` and accepts on their behalf (real token flow). */
export async function inviteAndAccept(
  inviter: TestUser,
  academyId: string,
  user: TestUser,
  roles: Database["public"]["Enums"]["app_role"][],
  studentId?: string,
) {
  const { data: token, error } = await inviter.client.rpc("create_invitation", {
    p_academy: academyId,
    p_email: user.email,
    p_roles: roles,
    p_student: studentId,
  });
  if (error) throw error;
  const { error: acceptError } = await user.client.rpc("accept_invitation", { p_token: token as string });
  if (acceptError) throw acceptError;
  // Refresh JWT-independent state: memberships are read per request, nothing to refresh.
  return token as string;
}

/** Creates a class with a session happening right now. */
export async function createLiveSession(owner: TestUser, academyId: string, name = "Fundamentos") {
  const { data: cls, error } = await owner.client
    .from("classes")
    .insert({ academy_id: academyId, name })
    .select("id")
    .single();
  if (error) throw error;
  const now = Date.now();
  const { data: session, error: sErr } = await owner.client
    .from("class_sessions")
    .insert({
      academy_id: academyId,
      class_id: cls.id,
      starts_at: new Date(now - 10 * 60_000).toISOString(),
      ends_at: new Date(now + 50 * 60_000).toISOString(),
      is_special: true,
    })
    .select("id")
    .single();
  if (sErr) throw sErr;
  return { classId: cls.id, sessionId: session.id };
}

export async function withPg<T>(fn: (pg: PgClient) => Promise<T>): Promise<T> {
  const pg = new PgClient({ connectionString: process.env.SUPABASE_DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres" });
  await pg.connect();
  try {
    return await fn(pg);
  } finally {
    await pg.end();
  }
}
