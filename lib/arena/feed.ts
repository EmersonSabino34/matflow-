import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { brandingUrl, BUCKETS } from "@/lib/storage";
import { addDays, formatCalendarDate, formatDateTime, formatTime, todayIn } from "@/lib/format";
import { localRangeToUtc } from "@/lib/domain/sessions";
import { EVENT_TYPE_LABEL } from "@/lib/domain/labels";
import { publicEnv } from "@/lib/env";
import type { ArenaFeed, ArenaSlide } from "./types";

type Admin = ReturnType<typeof createAdminClient>;

export interface DeviceAuth {
  display_id: string;
  academy_id: string;
  playlist_id: string | null;
  command: unknown;
  command_seq: number;
  effects_enabled: boolean;
}

export async function authenticateDevice(admin: Admin, token: string | null): Promise<DeviceAuth | null> {
  if (!token || token.length < 32 || token.length > 128) return null;
  const { data } = await admin.rpc("arena_display_auth", { p_token: token });
  return (data?.[0] as DeviceAuth | undefined) ?? null;
}

export function bearer(request: Request) {
  const h = request.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : null;
}

/**
 * Builds the slide feed for a paired display. This runs with the service
 * role, so EVERY query is explicitly scoped to the display's academy and
 * people only appear with an active `arena_display` consent (photos also need
 * `image` consent). Absences, defeats and private data are never included.
 */
export async function buildFeed(admin: Admin, device: DeviceAuth): Promise<ArenaFeed> {
  const academyId = device.academy_id;
  const { data: academy } = await admin
    .from("academies")
    .select("name, logo_path, cover_path, brand_primary, brand_accent, welcome_message, locale, timezone")
    .eq("id", academyId)
    .single();
  if (!academy) throw new Error("academy_not_found");
  const loc = { locale: academy.locale, timezone: academy.timezone };
  const today = todayIn(academy.timezone);

  const [{ data: display }, { data: items }, { data: consents }] = await Promise.all([
    admin.from("arena_displays").select("name, effects_enabled").eq("id", device.display_id).single(),
    device.playlist_id
      ? admin.from("arena_playlist_items").select("id, kind, duration_seconds, config, position").eq("playlist_id", device.playlist_id).eq("academy_id", academyId).eq("enabled", true).order("position")
      : Promise.resolve({ data: [] }),
    admin.from("current_consents").select("student_id, type, granted").eq("academy_id", academyId).in("type", ["arena_display", "image"]),
  ]);
  const allowed = new Set((consents ?? []).filter((c) => c.type === "arena_display" && c.granted).map((c) => c.student_id!));
  const photoOk = new Set((consents ?? []).filter((c) => c.type === "image" && c.granted).map((c) => c.student_id!));

  const signed = new Map<string, string>();
  async function sign(bucket: string, paths: string[]) {
    const unique = [...new Set(paths)].filter((p) => !signed.has(`${bucket}:${p}`));
    if (!unique.length) return;
    const { data } = await admin.storage.from(bucket).createSignedUrls(unique, 60 * 60 * 3);
    for (const d of data ?? []) if (d.path && d.signedUrl) signed.set(`${bucket}:${d.path}`, d.signedUrl);
  }
  const photoFor = (studentId: string, path: string | null) =>
    path && photoOk.has(studentId) ? (signed.get(`${BUCKETS.studentPhotos}:${path}`) ?? null) : null;

  const slides: ArenaSlide[] = [];
  for (const item of items ?? []) {
    const base = { id: item.id, duration: item.duration_seconds };
    const config = (item.config ?? {}) as Record<string, unknown>;
    switch (item.kind) {
      case "welcome":
        slides.push({ ...base, kind: "welcome", data: { title: academy.name, message: academy.welcome_message, coverUrl: brandingUrl(academy.cover_path) } });
        break;

      case "announcement": {
        const title = typeof config.title === "string" ? config.title : "";
        const body = typeof config.body === "string" ? config.body : "";
        if (title || body) slides.push({ ...base, kind: "announcement", data: { title, body } });
        break;
      }

      case "schedule_today": {
        const range = localRangeToUtc(today, addDays(today, 1), academy.timezone);
        const { data: sessions } = await admin
          .from("class_sessions")
          .select("starts_at, ends_at, status, title, instructor_user_id, class:classes(name, color)")
          .eq("academy_id", academyId)
          .gte("starts_at", range.from)
          .lt("starts_at", range.to)
          .order("starts_at");
        if (!sessions?.length) break;
        const ids = [...new Set(sessions.map((s) => s.instructor_user_id).filter(Boolean) as string[])];
        const { data: profiles } = ids.length ? await admin.from("profiles").select("id, full_name, display_name").in("id", ids) : { data: [] };
        const names = new Map((profiles ?? []).map((p) => [p.id, p.display_name || p.full_name]));
        slides.push({
          ...base,
          kind: "schedule_today",
          data: {
            dateLabel: formatCalendarDate(today, academy.locale, { weekday: "long", day: "numeric", month: "long" }),
            sessions: sessions.map((s) => ({
              name: s.title ?? s.class?.name ?? "Aula",
              time: `${formatTime(s.starts_at, loc)} – ${formatTime(s.ends_at, loc)}`,
              color: s.class?.color ?? academy.brand_primary,
              status: s.status,
              instructor: s.instructor_user_id ? (names.get(s.instructor_user_id) ?? null) : null,
            })),
          },
        });
        break;
      }

      case "birthdays": {
        const { data: students } = await admin
          .from("students")
          .select("id, full_name, display_name, birth_date, photo_path")
          .eq("academy_id", academyId)
          .in("status", ["active", "trial"])
          .not("birth_date", "is", null);
        const days = Math.min(Number(config.days ?? 7), 31);
        const upcoming = (students ?? [])
          .filter((s) => allowed.has(s.id))
          .map((s) => ({ s, next: nextBirthday(s.birth_date!, today) }))
          .filter((x) => daysBetween(today, x.next) <= days)
          .sort((a, b) => a.next.localeCompare(b.next))
          .slice(0, 12);
        if (!upcoming.length) break;
        await sign(BUCKETS.studentPhotos, upcoming.map((x) => x.s.photo_path).filter(Boolean) as string[]);
        slides.push({
          ...base,
          kind: "birthdays",
          data: {
            people: upcoming.map(({ s, next }) => ({
              name: s.display_name ?? s.full_name,
              photoUrl: photoFor(s.id, s.photo_path),
              isToday: next === today,
              dateLabel: next === today ? "Hoje" : formatCalendarDate(next, academy.locale, { day: "numeric", month: "long" }),
            })),
          },
        });
        break;
      }

      case "recent_graduations": {
        const { data: promos } = await admin
          .from("promotions")
          .select("student_id, degree, promoted_at, student:students(full_name, display_name, photo_path, status), rank:ranks(name, color_primary, color_secondary, bar_color), modality:modalities(name)")
          .eq("academy_id", academyId)
          .eq("is_initial", false)
          .gte("promoted_at", addDays(today, -Math.min(Number(config.days ?? 30), 90)))
          .order("promoted_at", { ascending: false })
          .limit(30);
        const list = (promos ?? []).filter((p) => allowed.has(p.student_id) && p.student && p.rank).slice(0, 8);
        if (!list.length) break;
        await sign(BUCKETS.studentPhotos, list.map((p) => p.student!.photo_path).filter(Boolean) as string[]);
        slides.push({
          ...base,
          kind: "recent_graduations",
          data: {
            items: list.map((p) => ({
              name: p.student!.display_name ?? p.student!.full_name,
              photoUrl: photoFor(p.student_id, p.student!.photo_path),
              rank: p.rank!.name,
              degree: p.degree,
              colors: { primary: p.rank!.color_primary, secondary: p.rank!.color_secondary, bar: p.rank!.bar_color },
              modality: p.modality?.name ?? "",
              dateLabel: formatCalendarDate(p.promoted_at, academy.locale, { day: "numeric", month: "short" }),
            })),
          },
        });
        break;
      }

      case "events": {
        const { data: events } = await admin
          .from("events")
          .select("title, starts_at, location, type")
          .eq("academy_id", academyId)
          .is("cancelled_at", null)
          .gte("starts_at", new Date().toISOString())
          .order("starts_at")
          .limit(4);
        if (!events?.length) break;
        slides.push({
          ...base,
          kind: "events",
          data: { items: events.map((e) => ({ title: e.title, dateLabel: formatDateTime(e.starts_at, loc), location: e.location, type: EVENT_TYPE_LABEL[e.type] })) },
        });
        break;
      }

      case "community_photos": {
        // Only photos a staff member explicitly approved for the screen.
        const { data: media } = await admin
          .from("post_media")
          .select("storage_path, post:posts!inner(arena_approved, deleted_at, academy_id, created_at)")
          .eq("academy_id", academyId)
          .eq("post.arena_approved", true)
          .is("post.deleted_at", null)
          .order("created_at", { ascending: false })
          .limit(8);
        if (!media?.length) break;
        await sign(BUCKETS.community, media.map((m) => m.storage_path));
        const photos = media.map((m) => signed.get(`${BUCKETS.community}:${m.storage_path}`)).filter(Boolean) as string[];
        if (photos.length) slides.push({ ...base, kind: "community_photos", data: { photos } });
        break;
      }

      case "checkin_qr": {
        const { data: token } = await admin.rpc("arena_checkin_token", { p_display: device.display_id });
        if (token) slides.push({ ...base, kind: "checkin_qr", data: { url: `${publicEnv.NEXT_PUBLIC_APP_URL}/c/${token}` } });
        break;
      }
    }
  }

  return {
    academy: { name: academy.name, logoUrl: brandingUrl(academy.logo_path), primary: academy.brand_primary, accent: academy.brand_accent },
    display: { id: device.display_id, name: display?.name ?? "Telão", effects: display?.effects_enabled ?? true },
    slides,
    generatedAt: new Date().toISOString(),
  };
}

function nextBirthday(birth: string, today: string) {
  const year = Number(today.slice(0, 4));
  const md = birth.slice(5);
  const candidate = (y: number) => {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    return `${y}-${md === "02-29" && !leap ? "02-28" : md}`;
  };
  const thisYear = candidate(year);
  return thisYear >= today ? thisYear : candidate(year + 1);
}

function daysBetween(a: string, b: string) {
  return Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
}
