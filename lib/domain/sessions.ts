import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { addDays, todayIn } from "@/lib/format";

/**
 * Materialises recurring schedules into concrete sessions for the next weeks.
 * Idempotent (unique schedule_id+starts_at), so calling it on page loads is
 * safe; the daily cron job does the same for academies nobody opened.
 */
export async function ensureUpcomingSessions(supabase: SupabaseClient<Database>, academyId: string, timezone: string, days = 21) {
  const today = todayIn(timezone);
  const { error } = await supabase.rpc("generate_class_sessions", {
    p_academy: academyId,
    p_from: addDays(today, -1),
    p_to: addDays(today, days),
  });
  if (error) console.error("[sessions] generate failed", error.message);
}

/** UTC bounds of a local calendar day range [fromDate, toDate] in a time zone. */
export function localRangeToUtc(fromDate: string, toDateExclusive: string, timezone: string) {
  return { from: zonedMidnightUtc(fromDate, timezone), to: zonedMidnightUtc(toDateExclusive, timezone) };
}

/** The UTC instant of local midnight for `isoDate` in `timezone`. */
export function zonedMidnightUtc(isoDate: string, timezone: string) {
  return zonedTimeToUtc(isoDate, "00:00", timezone);
}

/** The UTC instant (ISO string) of a local wall-clock time `HH:MM` on `isoDate` in `timezone`. */
export function zonedTimeToUtc(isoDate: string, time: string, timezone: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const [hh, mm] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  const offset = tzOffsetMs(new Date(guess), timezone);
  const first = guess - offset;
  // Re-evaluate once in case the offset differs at the corrected instant (DST edges).
  const offset2 = tzOffsetMs(new Date(first), timezone);
  return new Date(guess - offset2).toISOString();
}

function tzOffsetMs(date: Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit",
  }).formatToParts(date);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return asUtc - date.getTime();
}
