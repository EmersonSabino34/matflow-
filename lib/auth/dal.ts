import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/database.types";

export type Role = Database["public"]["Enums"]["app_role"];
export type Academy = Database["public"]["Tables"]["academies"]["Row"];

export interface SessionUser {
  id: string;
  email: string | null;
}

/** Verified identity from the JWT (signature checked by getClaims). */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : null };
});

export async function requireUser(): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  return user;
}

export interface AcademyContext {
  user: SessionUser;
  academy: Academy;
  roles: Role[];
  isOwner: boolean;
  isManager: boolean;
  isStaff: boolean;
  isFamily: boolean;
  features: Set<string>;
}

/**
 * Resolves the academy by slug for the current user. RLS already hides
 * academies the user does not belong to, so a missing row means 404 (we do
 * not reveal whether the slug exists).
 */
export const getAcademyContext = cache(async (slug: string): Promise<AcademyContext> => {
  const user = await requireUser();
  const supabase = await createClient();

  const { data: academy } = await supabase.from("academies").select("*").eq("slug", slug).maybeSingle();
  if (!academy) notFound();

  const [{ data: membership }, { data: features }] = await Promise.all([
    supabase.from("memberships").select("roles, status").eq("academy_id", academy.id).eq("user_id", user.id).maybeSingle(),
    supabase.rpc("academy_features", { p_academy: academy.id }),
  ]);

  const roles = membership?.status === "active" ? membership.roles : [];
  if (roles.length === 0) notFound();

  const isOwner = roles.includes("owner");
  const isManager = isOwner || roles.includes("admin");
  const isStaff = isManager || roles.includes("instructor");
  return {
    user,
    academy,
    roles,
    isOwner,
    isManager,
    isStaff,
    isFamily: roles.includes("student") || roles.includes("guardian"),
    features: new Set(features ?? []),
  };
});

export async function requireStaff(slug: string) {
  const ctx = await getAcademyContext(slug);
  if (!ctx.isStaff) notFound();
  return ctx;
}

export async function requireManager(slug: string) {
  const ctx = await getAcademyContext(slug);
  if (!ctx.isManager) notFound();
  return ctx;
}

export const isPlatformAdmin = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.rpc("is_platform_admin");
  return data === true;
});
