import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";
import type { AcademyContext } from "@/lib/auth/dal";

export interface SetupStep {
  done: boolean;
  title: string;
  text: string;
  href: string;
}

/**
 * "Primeiros passos" checklist, computed from real records only.
 * Shared by the setup page and the manager's home screen.
 */
export async function getSetupSteps(supabase: SupabaseClient<Database>, ctx: AcademyContext): Promise<SetupStep[]> {
  const id = ctx.academy.id;
  const base = `/a/${ctx.academy.slug}`;
  const count = async (q: PromiseLike<{ count: number | null }>) => (await q).count ?? 0;

  const [modalities, classes, schedules, students, team, familyInvites, displays, sub] = await Promise.all([
    count(supabase.from("modalities").select("id", { count: "exact", head: true }).eq("academy_id", id)),
    count(supabase.from("classes").select("id", { count: "exact", head: true }).eq("academy_id", id)),
    count(supabase.from("class_schedules").select("id", { count: "exact", head: true }).eq("academy_id", id)),
    count(supabase.from("students").select("id", { count: "exact", head: true }).eq("academy_id", id)),
    supabase.rpc("team_members", { p_academy: id }),
    count(supabase.from("invitations").select("id", { count: "exact", head: true }).eq("academy_id", id).overlaps("roles", ["student", "guardian"])),
    ctx.features.has("arena") ? count(supabase.from("arena_displays").select("id", { count: "exact", head: true }).eq("academy_id", id)) : Promise.resolve(-1),
    supabase.from("academy_subscriptions").select("status").eq("academy_id", id).maybeSingle(),
  ]);
  const members = team.data ?? [];
  const staffCount = members.filter((m) => m.roles.some((r) => r === "admin" || r === "instructor" || r === "owner")).length;
  const familyCount = members.filter((m) => m.roles.some((r) => r === "student" || r === "guardian")).length;

  return [
    { done: true, title: "Criar conta e academia", text: "Feito! Sua academia já está no ar.", href: base },
    { done: Boolean(ctx.academy.logo_path), title: "Logotipo, cores e mensagem", text: "Personalize o app e o telão com a identidade da academia.", href: `${base}/settings` },
    { done: modalities > 0, title: "Modalidade e graduação", text: "Revise as faixas, os graus e os requisitos.", href: `${base}/graduation` },
    { done: classes > 0 && schedules > 0, title: "Turmas e horários", text: "Crie turmas com horários semanais — a agenda é gerada automaticamente.", href: `${base}/classes` },
    { done: staffCount > 1, title: "Convidar professores", text: "Professores fazem a chamada, registram graduações e criam eventos.", href: `${base}/team` },
    { done: students > 0, title: "Cadastrar alunos", text: "Adultos e crianças, com responsáveis e autorizações.", href: `${base}/students/new` },
    { done: familyCount > 0 || familyInvites > 0, title: "Convidar alunos e responsáveis", text: "Pela página de cada aluno, para ligar a conta ao perfil certo.", href: `${base}/students` },
    ...(displays >= 0 ? [{ done: displays > 0, title: "Conectar o telão", text: "Abra /arena na TV e digite o código aqui.", href: `${base}/arena` }] : []),
    { done: sub.data?.status === "active", title: "Escolher um plano", text: "Continue usando após o período de teste.", href: `${base}/billing` },
  ];
}
