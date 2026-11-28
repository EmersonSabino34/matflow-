/**
 * End-to-end smoke test against a running app + local Supabase.
 *   1. npx supabase start && npm run dev
 *   2. node --env-file=.env.local scripts/smoke.mts
 * Creates isolated test users/academy (suffix per run), signs in exactly like
 * the browser does (SSR cookies), renders every main route and walks the
 * Arena device + QR check-in flows. Test data is marked "[smoke]".
 */
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";

const APP = process.env.SMOKE_APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "http://127.0.0.1:3000";
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const run = randomUUID().slice(0, 6);
let failures = 0;

function check(ok: boolean, label: string, extra = "") {
  console.log(`${ok ? "✔" : "✘"} ${label}${extra ? ` — ${extra}` : ""}`);
  if (!ok) failures++;
}

async function session(label: string, name: string) {
  const email = `${label}-${run}@smoke.matflow.local`;
  const password = `Pw-${randomUUID()}`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: `${name} [smoke]` } });
  if (error) throw error;
  const jar = new Map<string, string>();
  const client = createServerClient(URL_, KEY, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error: e2 } = await client.auth.signInWithPassword({ email, password });
  if (e2) throw e2;
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
  return { id: data.user.id, email, client, cookie };
}

async function page(path: string, cookie: string, expect: { status?: number; text?: string } = {}) {
  const res = await fetch(`${APP}${path}`, { headers: { cookie }, redirect: "manual" });
  const html = res.status === 200 ? await res.text() : "";
  const status = expect.status ?? 200;
  const broken = /Algo deu errado|Application error|Unhandled Runtime Error/.test(html);
  const missing = expect.text && status === 200 && !html.includes(expect.text);
  check(res.status === status && !broken && !missing, `GET ${path}`, `${res.status}${broken ? " (error boundary)" : ""}${missing ? ` (missing "${expect.text}")` : ""}`);
  return html;
}

const owner = await session("owner", "Dona Smoke");
const student = await session("student", "Aluno Smoke");

// --- Academy setup through the same RPCs/policies the app uses -------------
const slug = `smoke-${run}`;
const { data: academyId, error: aErr } = await owner.client.rpc("create_academy", { p_name: `Academia Smoke ${run}`, p_slug: slug, p_country: "PT", p_timezone: "Europe/Lisbon", p_currency: "EUR", p_locale: "pt-PT" });
if (aErr) throw aErr;
const { data: modality } = await owner.client.from("modalities").insert({ academy_id: academyId, name: "Jiu-Jitsu", kind: "bjj" }).select("id").single();
const { data: rank } = await owner.client.from("ranks").insert({ academy_id: academyId, modality_id: modality!.id, name: "Azul", color_primary: "#1F4FBF", bar_color: "#111111", position: 1 }).select("id").single();
const { data: st } = await owner.client.from("students").insert({ academy_id: academyId, full_name: "Aluno Smoke [smoke]", birth_date: new Date().toISOString().slice(0, 10).replace(/^\d{4}/, "2001") }).select("id").single();
await owner.client.from("consents").insert([
  { academy_id: academyId, student_id: st!.id, type: "arena_display", granted: true, granted_by_user_id: owner.id, granted_by_name: "Aluno Smoke", method: "paper" },
]);
const { data: cls } = await owner.client.from("classes").insert({ academy_id: academyId, name: "Fundamentos [smoke]", modality_id: modality!.id, instructor_user_id: owner.id }).select("id").single();
const now = Date.now();
const { data: sess } = await owner.client.from("class_sessions").insert({ academy_id: academyId, class_id: cls!.id, starts_at: new Date(now - 600_000).toISOString(), ends_at: new Date(now + 3_000_000).toISOString(), is_special: true }).select("id").single();
await owner.client.from("class_enrollments").insert({ academy_id: academyId, class_id: cls!.id, student_id: st!.id });
await owner.client.from("promotions").insert({ academy_id: academyId, student_id: st!.id, modality_id: modality!.id, rank_id: rank!.id, degree: 1 });
const { data: ev } = await owner.client.from("events").insert({ academy_id: academyId, title: "Seminário [smoke]", type: "seminar", starts_at: new Date(now + 7 * 86400_000).toISOString(), capacity: 10 }).select("id").single();
await owner.client.from("posts").insert({ academy_id: academyId, author_user_id: owner.id, body: "Bem-vindos ao mural [smoke]" });
const { data: inviteToken } = await owner.client.rpc("create_invitation", { p_academy: academyId, p_email: student.email, p_roles: ["student"], p_student: st!.id });

// --- Public pages ------------------------------------------------------------
await page("/", "", { text: "MATFLOW" });
await page("/pricing", "", { text: "MATFLOW Pro" });
await page("/login", "", { text: "Bem-vindo" });
await page("/signup", "", { text: "Crie sua conta" });
await page(`/invite/${inviteToken}`, "", { text: `Academia Smoke ${run}` });
await page("/arena", "");
await page(`/a/${slug}`, "", { status: 307 }); // protected -> login

// --- Owner pages -------------------------------------------------------------
const c = owner.cookie();
const base = `/a/${slug}`;
await page("/app", c, { status: 200 });
await page(base, c, { text: "Presenças por dia" });
await page(`${base}/students`, c, { text: "Aluno Smoke" });
await page(`${base}/students/new`, c, { text: "Novo aluno" });
await page(`${base}/students/${st!.id}`, c, { text: "MATFLOW Passport" });
await page(`${base}/students/${st!.id}/edit`, c, { text: "Editar" });
await page(`${base}/classes`, c, { text: "Fundamentos" });
await page(`${base}/classes/${cls!.id}`, c, { text: "Horários semanais" });
await page(`${base}/schedule`, c, { text: "Agenda" });
await page(`${base}/schedule?view=month`, c, { text: "Agenda" });
await page(`${base}/sessions/${sess!.id}`, c, { text: "Chamada" });
await page(`${base}/graduation`, c, { text: "Registrar graduação" });
await page(`${base}/community`, c, { text: "Bem-vindos ao mural" });
await page(`${base}/events`, c, { text: "Seminário" });
await page(`${base}/events/${ev!.id}`, c, { text: "Participantes" });
await page(`${base}/birthdays`, c, { text: "Aniversários" });
await page(`${base}/arena`, c, { text: "Conectar telão" });
await page(`${base}/team`, c, { text: "Convites pendentes" });
await page(`${base}/settings`, c, { text: "Identidade visual" });
await page(`${base}/settings/qr`, c, { text: "Check-in do treino" });
await page(`${base}/setup`, c, { text: "Primeiros passos" });
await page(`${base}/billing`, c, { text: "Assinatura MATFLOW" });
await page(`${base}/notifications`, c, { text: "Notificações" });
await page("/onboarding", c, { text: "Vamos criar sua academia" });
await page("/admin", c, { text: "Página não encontrada", status: 200 }).catch(() => undefined);

// --- Student joins through the invitation and checks in by QR ---------------
const { error: accErr } = await student.client.rpc("accept_invitation", { p_token: inviteToken as string });
check(!accErr, "student accepts invitation");
const sc = student.cookie();
await page(base, sc, { text: "Seu espaço na academia" });
await page(`${base}/me`, sc, { text: "Privacidade e autorizações" });
await page(`${base}/students`, sc, { text: "Página não encontrada" }); // staff-only area is hidden
const { data: qr } = await owner.client.rpc("issue_checkin_token", { p_kind: "s", p_ref: sess!.id });
await page(`/c/${qr}`, sc, { text: "Confirmar presença" });
const { data: checkin } = await student.client.rpc("checkin_with_token", { p_token: qr as string });
check((checkin as { result?: string })?.result === "ok", "QR check-in records presence", JSON.stringify(checkin));

// --- Arena device flow (HTTP API used by the TV) -----------------------------
const pair = await (await fetch(`${APP}/api/arena/pair`, { method: "POST" })).json();
check(/^[A-Z2-9]{6}$/.test(pair.code ?? ""), "arena: pairing code issued");
const { error: claimErr } = await owner.client.rpc("arena_claim_pairing", { p_code: pair.code, p_academy: academyId, p_name: "TV [smoke]" });
check(!claimErr, "arena: manager claims code", claimErr?.message);
const status = await (await fetch(`${APP}/api/arena/pair/status`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: pair.code, secret: pair.secret }) })).json();
check(status.status === "paired", "arena: device sees paired");
const feedRes = await fetch(`${APP}/api/arena/feed`, { method: "POST", headers: { Authorization: `Bearer ${pair.secret}` } });
const feed = await feedRes.json();
const kinds = (feed.slides ?? []).map((s: { kind: string }) => s.kind);
check(feedRes.status === 200 && kinds.includes("welcome") && kinds.includes("checkin_qr") && kinds.includes("schedule_today"), "arena: feed with slides", kinds.join(","));
check(kinds.includes("birthdays") && kinds.includes("recent_graduations"), "arena: consented student appears in birthdays/graduations");
const hb = await fetch(`${APP}/api/arena/heartbeat`, { method: "POST", headers: { Authorization: `Bearer ${pair.secret}` } });
check(hb.status === 200, "arena: heartbeat");
const bad = await fetch(`${APP}/api/arena/feed`, { method: "POST", headers: { Authorization: `Bearer ${"0".repeat(64)}` } });
check(bad.status === 401, "arena: invalid token rejected");

// --- Cron job ------------------------------------------------------------------
const cronNo = await fetch(`${APP}/api/cron/daily`, { method: "POST" });
check(cronNo.status === 401, "cron: rejects missing secret");
const cronOk = await fetch(`${APP}/api/cron/daily`, { method: "POST", headers: { Authorization: `Bearer ${process.env.CRON_SECRET}` } });
check(cronOk.status === 200, "cron: runs with secret", JSON.stringify(await cronOk.json()));

console.log(failures ? `\n${failures} check(s) failed` : "\nAll smoke checks passed");
process.exit(failures ? 1 : 0);
