import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

type Db = SupabaseClient<Database>;

/** Reference data used by many forms (units, modalities, ranks). RLS-scoped. */
export async function getAcademyReference(supabase: Db, academyId: string) {
  const [{ data: units }, { data: modalities }, { data: ranks }] = await Promise.all([
    supabase.from("units").select("id, name, is_primary").eq("academy_id", academyId).order("is_primary", { ascending: false }).order("name"),
    supabase.from("modalities").select("id, name, kind, color").eq("academy_id", academyId).order("created_at"),
    supabase
      .from("ranks")
      .select("id, modality_id, name, audience, color_primary, color_secondary, bar_color, max_degrees, position, min_months, min_classes, min_age, max_age, requirements")
      .eq("academy_id", academyId)
      .order("audience")
      .order("position"),
  ]);
  return { units: units ?? [], modalities: modalities ?? [], ranks: ranks ?? [] };
}

/** Staff members (owners, admins, instructors) with display names. */
export async function getStaff(supabase: Db, academyId: string) {
  const { data } = await supabase.rpc("team_members", { p_academy: academyId });
  return (data ?? [])
    .filter((m) => m.status === "active" && m.roles.some((r) => r === "owner" || r === "admin" || r === "instructor"))
    .map((m) => ({ user_id: m.user_id, name: m.display_name || m.full_name || m.email || "Sem nome", roles: m.roles }));
}

/** Map of user id -> display name for profiles visible to the caller. */
export async function profileNames(supabase: Db, ids: Array<string | null | undefined>) {
  const unique = [...new Set(ids.filter((x): x is string => Boolean(x)))];
  const map = new Map<string, { name: string; avatar_path: string | null }>();
  if (!unique.length) return map;
  const { data } = await supabase.from("profiles").select("id, full_name, display_name, avatar_path").in("id", unique);
  for (const p of data ?? []) map.set(p.id, { name: p.display_name || p.full_name || "Membro", avatar_path: p.avatar_path });
  return map;
}

/**
 * Students the signed-in account acts for in this academy: their own
 * student profile (adult) plus children linked as guardian.
 */
export async function getMyStudents(supabase: Db, userId: string, academyId: string) {
  const [{ data: own }, { data: links }] = await Promise.all([
    supabase.from("students").select("id, full_name, display_name, photo_path, status, birth_date").eq("academy_id", academyId).eq("user_id", userId),
    supabase
      .from("student_guardians")
      .select("student:students(id, full_name, display_name, photo_path, status, birth_date, academy_id)")
      .eq("guardian_user_id", userId)
      .eq("academy_id", academyId),
  ]);
  const kids = (links ?? []).map((l) => l.student).filter((s): s is NonNullable<typeof s> => Boolean(s));
  const all = [...(own ?? []), ...kids];
  return all.filter((s, i) => all.findIndex((x) => x.id === s.id) === i);
}
