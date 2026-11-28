import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { Role } from "@/lib/auth/dal";
import { publicEnv } from "@/lib/env";
import { escapeHtml, sendEmail, type EmailResult } from "@/lib/integrations/email";

export const ROLE_LABELS: Record<Role, string> = {
  owner: "Proprietário",
  admin: "Administrador",
  instructor: "Professor",
  student: "Aluno",
  guardian: "Responsável",
};

export interface InviteOutcome {
  link: string;
  email: EmailResult;
}

/** Creates an invitation (authorised by the DB) and e-mails it when configured. */
export async function inviteMember(
  supabase: SupabaseClient<Database>,
  input: { academyId: string; academyName: string; email: string; roles: Role[]; studentId?: string; studentName?: string },
): Promise<{ ok: true; outcome: InviteOutcome } | { ok: false; error: { message: string; code?: string } }> {
  const { data: token, error } = await supabase.rpc("create_invitation", {
    p_academy: input.academyId,
    p_email: input.email,
    p_roles: input.roles,
    p_student: input.studentId,
  });
  if (error || !token) return { ok: false, error: error ?? { message: "invitation_failed" } };

  const link = `${publicEnv.NEXT_PUBLIC_APP_URL}/invite/${token}`;
  const roleText = input.roles.map((r) => ROLE_LABELS[r]).join(", ");
  const who = input.studentName ? ` (${input.studentName})` : "";
  const email = await sendEmail({
    to: input.email,
    subject: `Convite para ${input.academyName} no MATFLOW`,
    text: `Você foi convidado para ${input.academyName} como ${roleText}${who}.\n\nAceite o convite: ${link}\n\nO link expira em 14 dias.`,
    html: `<p>Você foi convidado para <strong>${escapeHtml(input.academyName)}</strong> como ${escapeHtml(roleText)}${escapeHtml(who)}.</p>
<p><a href="${link}">Aceitar convite</a></p><p style="color:#666">O link expira em 14 dias.</p>`,
  });
  return { ok: true, outcome: { link, email } };
}
