"use server";

import { z } from "zod";
import { requireUser } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage } from "@/lib/actions";
import type { CheckinResult } from "@/lib/domain/checkin";

export async function performCheckin(input: { token: string; studentId?: string; sessionId?: string }): Promise<CheckinResult | { error: string }> {
  await requireUser();
  const parsed = z
    .object({ token: z.string().min(10).max(200), studentId: z.uuid().optional(), sessionId: z.uuid().optional() })
    .safeParse(input);
  if (!parsed.success) return { error: "Dados inválidos." };
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("checkin_with_token", {
    p_token: parsed.data.token,
    p_student: parsed.data.studentId,
    p_session: parsed.data.sessionId,
  });
  if (error) return { error: dbErrorMessage(error) };
  return data as unknown as CheckinResult;
}
