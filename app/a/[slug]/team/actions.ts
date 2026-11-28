"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { requireManager, requireStaff, type Role } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { dbErrorMessage, fail, fromZod, ok, type ActionState } from "@/lib/actions";
import { inviteMember } from "@/lib/domain/invitations";

const ROLES = ["owner", "admin", "instructor", "student", "guardian"] as const;

export async function inviteTeamMember(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireStaff(slug);
  const parsed = z
    .object({
      email: z.email("E-mail inválido.").trim().toLowerCase(),
      roles: z.array(z.enum(ROLES)).min(1, "Escolha ao menos um papel."),
    })
    .safeParse({ email: fd.get("email"), roles: fd.getAll("roles") });
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const result = await inviteMember(supabase, {
    academyId: ctx.academy.id,
    academyName: ctx.academy.name,
    email: parsed.data.email,
    roles: parsed.data.roles as Role[],
  });
  if (!result.ok) return fail(dbErrorMessage(result.error));
  refresh();
  return ok(result.outcome.email.sent ? "Convite enviado por e-mail." : "Convite criado. Copie o link e envie à pessoa.", { link: result.outcome.link });
}

export async function updateMemberRoles(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  await requireManager(slug);
  const parsed = z
    .object({
      membership_id: z.uuid(),
      roles: z.array(z.enum(ROLES)).min(1, "Mantenha ao menos um papel."),
      status: z.enum(["active", "disabled"]),
    })
    .safeParse({ membership_id: fd.get("membership_id"), roles: fd.getAll("roles"), status: fd.get("status") });
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.rpc("set_member_roles", {
    p_membership: parsed.data.membership_id,
    p_roles: parsed.data.roles,
    p_status: parsed.data.status,
  });
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Permissões atualizadas.");
}

export async function revokeInvitation(slug: string, _prev: ActionState, fd: FormData): Promise<ActionState> {
  const ctx = await requireManager(slug);
  const id = z.uuid().safeParse(fd.get("invitation_id"));
  if (!id.success) return fail("Convite inválido.");
  const supabase = await createClient();
  const { error } = await supabase.from("invitations").update({ revoked_at: new Date().toISOString() }).eq("id", id.data).eq("academy_id", ctx.academy.id);
  if (error) return fail(dbErrorMessage(error));
  refresh();
  return ok("Convite revogado.");
}
