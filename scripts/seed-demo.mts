/**
 * Creates a clearly-labelled DEMO academy for local development and sales demos.
 *   node --env-file=.env.local scripts/seed-demo.mts
 *
 * Everything created here is fictitious and marked "[DEMO]". The script refuses
 * to run against a non-local Supabase unless --allow-remote is passed.
 * Re-running creates another, independent demo academy.
 */
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { rankRowsFor } from "../lib/domain/ranks.ts";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const isLocal = /127\.0\.0\.1|localhost/.test(url);
if (!isLocal && !process.argv.includes("--allow-remote")) {
  console.error(`Refusing to seed demo data into a non-local database (${url}). Pass --allow-remote to override.`);
  process.exit(1);
}

const admin = createClient(url, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const suffix = randomUUID().slice(0, 4);
const password = "demo-matflow-2026";

async function user(label: string, name: string) {
  const email = `${label}.${suffix}@demo.matflow.local`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `${name} [DEMO]` } });
  if (error) throw error;
  return { id: data.user.id, email };
}

const owner = await user("dono", "Dono Demonstração");
const instructor = await user("professor", "Professor Demonstração");
const guardian = await user("responsavel", "Responsável Demonstração");

// Create the academy as the owner would (through the RPC, honouring all rules).
const ownerClient = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, { auth: { persistSession: false } });
await ownerClient.auth.signInWithPassword({ email: owner.email, password });
const slug = `demo-${suffix}`;
const { data: academyId, error } = await ownerClient.rpc("create_academy", {
  p_name: "[DEMO] Academia Demonstração", p_slug: slug, p_country: "PT", p_timezone: "Europe/Lisbon", p_currency: "EUR", p_locale: "pt-PT",
});
if (error) throw error;
const A = academyId as string;

await admin.from("academies").update({ welcome_message: "Academia de demonstração do MATFLOW — dados fictícios." }).eq("id", A);
await admin.from("memberships").insert([
  { academy_id: A, user_id: instructor.id, roles: ["instructor"] },
  { academy_id: A, user_id: guardian.id, roles: ["guardian"] },
]);

const { data: mod } = await admin.from("modalities").insert({ academy_id: A, name: "Jiu-Jitsu", kind: "bjj" }).select("id").single();
await admin.from("ranks").insert(rankRowsFor("bjj", A, mod!.id));
const { data: ranks } = await admin.from("ranks").select("id, name, audience").eq("modality_id", mod!.id);
const rankId = (name: string, audience = "adult") => ranks!.find((r) => r.name === name && r.audience === audience)?.id;

const names = ["Ana [DEMO]", "Bruno [DEMO]", "Carla [DEMO]", "Diego [DEMO]", "Eva [DEMO]", "Fábio [DEMO]", "Gabi [DEMO]", "Hugo [DEMO]"];
const today = new Date();
const studentIds: string[] = [];
for (const [i, name] of names.entries()) {
  const birth = new Date(Date.UTC(1988 + i, today.getUTCMonth(), today.getUTCDate() + i)).toISOString().slice(0, 10);
  const { data: s } = await admin.from("students").insert({ academy_id: A, full_name: name, birth_date: birth, enrolled_at: "2025-09-01" }).select("id").single();
  studentIds.push(s!.id);
  await admin.from("consents").insert(["arena_display", "community"].map((type) => ({
    academy_id: A, student_id: s!.id, type, granted: true, granted_by_user_id: owner.id, granted_by_name: `${name} (demo)`, method: "paper",
  })));
  const belt = ["Branca", "Azul", "Roxa", "Marrom"][i % 4];
  if (rankId(belt)) await admin.from("promotions").insert({ academy_id: A, student_id: s!.id, modality_id: mod!.id, rank_id: rankId(belt)!, degree: i % 3, promoted_by: instructor.id });
}
const { data: kid } = await admin.from("students").insert({ academy_id: A, full_name: "Criança [DEMO]", birth_date: "2016-05-20" }).select("id").single();
await admin.from("student_guardians").insert({ academy_id: A, student_id: kid!.id, guardian_user_id: guardian.id, name: "Responsável Demonstração", email: guardian.email });

for (const [name, color, weekday, start, end] of [["Fundamentos", "#3355FF", 1, "19:00", "20:00"], ["Avançado", "#6A2C91", 3, "19:00", "20:30"], ["Kids", "#F2B33D", 2, "18:00", "19:00"]] as const) {
  const { data: c } = await admin.from("classes").insert({ academy_id: A, name, color, modality_id: mod!.id, instructor_user_id: instructor.id, capacity: 20 }).select("id").single();
  await admin.from("class_schedules").insert({ academy_id: A, class_id: c!.id, weekday, start_time: start, end_time: end, valid_from: "2026-01-01" });
  const members = name === "Kids" ? [kid!.id] : studentIds;
  await admin.from("class_enrollments").insert(members.map((sid) => ({ academy_id: A, class_id: c!.id, student_id: sid, enrolled_at: "2026-01-01" })));
}
await admin.rpc("generate_class_sessions", { p_academy: A, p_from: new Date(Date.now() - 28 * 86400000).toISOString().slice(0, 10), p_to: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10) });
const { data: past } = await admin.from("class_sessions").select("id, starts_at, class_id").eq("academy_id", A).lt("starts_at", new Date().toISOString());
const rows = [];
for (const [k, s] of (past ?? []).entries()) for (const [j, sid] of studentIds.entries()) if ((k + j) % 3) rows.push({ academy_id: A, session_id: s.id, student_id: sid, status: "present" as const, method: "instructor" as const, recorded_by: instructor.id, checked_in_at: s.starts_at });
// Only enrolled students get attendance (enrolment checks happen in the roll call); ignore conflicts.
for (let i = 0; i < rows.length; i += 200) await admin.from("attendances").upsert(rows.slice(i, i + 200), { onConflict: "session_id,student_id", ignoreDuplicates: true });

await admin.from("events").insert({ academy_id: A, title: "[DEMO] Seminário de guarda", type: "seminar", starts_at: new Date(Date.now() + 10 * 86400000).toISOString(), capacity: 30, location: "Tatame principal" });
await admin.from("posts").insert({ academy_id: A, author_user_id: instructor.id, body: "[DEMO] Bem-vindos ao mural da academia de demonstração!" });

console.log(`
Demo academy ready (all data is fictitious and marked [DEMO]):
  URL:        ${process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:3000"}/a/${slug}
  Owner:      ${owner.email}
  Instructor: ${instructor.email}
  Guardian:   ${guardian.email}
  Password:   ${password}
`);
