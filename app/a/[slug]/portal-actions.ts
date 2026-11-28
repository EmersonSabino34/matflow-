"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { getAcademyContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, ok, type ActionState } from "@/lib/actions";

/** In-app check-in (only when the academy enables it; validated by the DB). */
export async function checkinFromApp(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await getAcademyContext(slug);
  const parsed = z.object({ session_id: z.uuid(), student_id: z.uuid() }).safeParse({ session_id: fd.get("session_id"), student_id: fd.get("student_id") });
  if (!parsed.success) return fail("Dados inválidos.");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("checkin_from_app", { p_session: parsed.data.session_id, p_student: parsed.data.student_id });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  const result = (data ?? {}) as { result?: string; attendance_status?: string };
  if (result.result === "already") return ok("Presença já registrada.");
  return ok(result.attendance_status === "pending" ? "Check-in enviado — aguardando confirmação do professor." : "Oss! Presença registrada.");
}
