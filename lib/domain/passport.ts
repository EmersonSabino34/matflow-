import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import { BUCKETS, signPaths } from "@/lib/storage";
import { profileNames } from "./academy-data";

type Db = SupabaseClient<Database>;

export interface StudentStats {
  total_classes: number;
  classes_this_month: number;
  classes_this_year: number;
  training_hours: number;
  first_class_at: string | null;
  last_class_at: string | null;
  current_week_streak: number;
  longest_week_streak: number;
  attendance_rate_90d: number | null;
}

/** Everything the MATFLOW Passport shows, loaded through RLS (caller's view). */
export async function loadPassport(supabase: Db, studentId: string) {
  const { data: student } = await supabase.from("students").select("*").eq("id", studentId).maybeSingle();
  if (!student) return null;

  const [{ data: stats }, { data: promotions }, { data: attendances }, { data: consents }, { data: guardians }] = await Promise.all([
    supabase.rpc("student_stats", { p_student: studentId }),
    supabase
      .from("promotions")
      .select("id, promoted_at, degree, notes, is_initial, promoted_by, modality:modalities(id, name), rank:ranks(id, name, color_primary, color_secondary, bar_color, max_degrees)")
      .eq("student_id", studentId)
      .order("promoted_at", { ascending: false })
      .order("created_at", { ascending: false }),
    supabase
      .from("attendances")
      .select("id, status, method, checked_in_at, justification, session:class_sessions(id, starts_at, title, class:classes(name, color))")
      .eq("student_id", studentId)
      .order("checked_in_at", { ascending: false })
      .limit(20),
    supabase.from("consents").select("id, type, granted, granted_by_name, method, created_at").eq("student_id", studentId).order("created_at", { ascending: false }),
    supabase.from("student_guardians").select("id, name, email, phone, relationship, guardian_user_id, is_legal_guardian").eq("student_id", studentId).order("created_at"),
  ]);

  // Current rank per modality = first promotion seen per modality (list is newest first).
  const current = new Map<string, NonNullable<typeof promotions>[number]>();
  for (const p of promotions ?? []) if (p.modality && !current.has(p.modality.id)) current.set(p.modality.id, p);

  const latestConsent = new Map<string, { granted: boolean; at: string; by: string }>();
  for (const c of consents ?? []) if (!latestConsent.has(c.type)) latestConsent.set(c.type, { granted: c.granted, at: c.created_at, by: c.granted_by_name });

  const [photos, names] = await Promise.all([
    signPaths(supabase, BUCKETS.studentPhotos, [student.photo_path]),
    profileNames(supabase, (promotions ?? []).map((p) => p.promoted_by)),
  ]);

  return {
    student,
    photoUrl: student.photo_path ? (photos.get(student.photo_path) ?? null) : null,
    stats: (stats ?? null) as StudentStats | null,
    promotions: promotions ?? [],
    currentRanks: [...current.values()],
    attendances: attendances ?? [],
    consents: consents ?? [],
    latestConsent,
    guardians: guardians ?? [],
    promoterNames: names,
  };
}

export type PassportData = NonNullable<Awaited<ReturnType<typeof loadPassport>>>;
