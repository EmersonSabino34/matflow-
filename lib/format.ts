/**
 * Locale/time-zone aware formatting. Always pass the academy's locale and
 * timezone so a Lisbon academy and a São Paulo academy each see local times.
 */
export interface Locality {
  locale: string;
  timezone: string;
  currency?: string;
}

export function formatDate(value: string | Date, loc: Locality, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  return new Intl.DateTimeFormat(loc.locale, { timeZone: loc.timezone, ...opts }).format(new Date(value));
}

export function formatTime(value: string | Date, loc: Locality) {
  return new Intl.DateTimeFormat(loc.locale, { timeZone: loc.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(value));
}

export function formatDateTime(value: string | Date, loc: Locality) {
  return new Intl.DateTimeFormat(loc.locale, {
    timeZone: loc.timezone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export function formatWeekday(value: string | Date, loc: Locality, style: "long" | "short" = "long") {
  return new Intl.DateTimeFormat(loc.locale, { timeZone: loc.timezone, weekday: style }).format(new Date(value));
}

/** Plain calendar dates (YYYY-MM-DD) must not shift with time zones. */
export function formatCalendarDate(isoDate: string, locale: string, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat(locale, { timeZone: "UTC", ...opts }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatMoney(cents: number, currency: string, locale: string) {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(cents / 100);
}

export function formatNumber(value: number, locale: string) {
  return new Intl.NumberFormat(locale).format(value);
}

/** Today's date (YYYY-MM-DD) in a given IANA time zone. */
export function todayIn(timezone: string, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export function addDays(isoDate: string, days: number) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/** Monday of the ISO week containing isoDate. */
export function startOfWeek(isoDate: string) {
  const [y, m, d] = isoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = (dt.getUTCDay() + 6) % 7; // 0 = Monday
  return addDays(isoDate, -dow);
}

/** Age in full years on a reference date (YYYY-MM-DD). */
export function ageOn(birthDate: string, onDate: string) {
  const [by, bm, bd] = birthDate.split("-").map(Number);
  const [y, m, d] = onDate.split("-").map(Number);
  let age = y - by;
  if (m < bm || (m === bm && d < bd)) age -= 1;
  return age;
}

export const WEEKDAYS_PT = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;

/** Local date (YYYY-MM-DD) and time (HH:MM) of a UTC instant in a time zone. */
export function zonedParts(value: string | Date, timezone: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    hourCycle: "h23",
    year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
  }).formatToParts(new Date(value));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}
