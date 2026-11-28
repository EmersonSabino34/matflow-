import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import { addDays, todayIn } from "@/lib/format";

/**
 * Daily maintenance job (schedule with Vercel Cron, Supabase pg_cron or any
 * scheduler): `Authorization: Bearer $CRON_SECRET`.
 *  - materialises class sessions for the next 21 days for every active academy
 *  - notifies staff about today's birthdays (in-app, de-duplicated per day)
 * Every step is idempotent, so retries or double runs are harmless.
 */
export async function POST(request: Request) {
  return run(request);
}
export async function GET(request: Request) {
  return run(request);
}

function authorized(request: Request) {
  const secret = process.env.CRON_SECRET;
  const header = request.headers.get("authorization") ?? "";
  if (!secret) return false;
  const expected = Buffer.from(`Bearer ${secret}`);
  const got = Buffer.from(header);
  return got.length === expected.length && timingSafeEqual(got, expected);
}

async function run(request: Request) {
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const admin = createAdminClient();
  const { data: academies, error } = await admin.from("academies").select("id, name, timezone").eq("status", "active");
  if (error) return Response.json({ error: "db_error" }, { status: 500 });

  const report = { academies: academies.length, sessionsCreated: 0, birthdayNotifications: 0, failures: [] as string[] };
  for (const a of academies) {
    try {
      const today = todayIn(a.timezone);
      const { data: created } = await admin.rpc("generate_class_sessions", { p_academy: a.id, p_from: today, p_to: addDays(today, 21) });
      report.sessionsCreated += created ?? 0;

      const { data: students } = await admin.from("students").select("id, full_name, display_name, birth_date").eq("academy_id", a.id).in("status", ["active", "trial"]).not("birth_date", "is", null);
      const md = today.slice(5);
      const birthdays = (students ?? []).filter((s) => s.birth_date!.slice(5) === md || (md === "02-28" && s.birth_date!.slice(5) === "02-29"));
      if (birthdays.length) {
        const { data: staff } = await admin.from("memberships").select("user_id").eq("academy_id", a.id).eq("status", "active").overlaps("roles", ["owner", "admin", "instructor"]);
        const names = birthdays.map((b) => b.display_name ?? b.full_name).join(", ");
        for (const m of staff ?? []) {
          await admin.rpc("notify", {
            p_user: m.user_id,
            p_academy: a.id,
            p_kind: "birthday.today",
            p_title: `🎂 Aniversário hoje: ${names}`,
            p_body: "Que tal uma mensagem no mural ou um destaque no telão?",
            p_dedupe_key: `birthday:${a.id}:${today}`,
          });
          report.birthdayNotifications += 1;
        }
      }
    } catch (err) {
      console.error("[cron] academy failed", a.id, err);
      report.failures.push(a.id);
    }
  }
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
