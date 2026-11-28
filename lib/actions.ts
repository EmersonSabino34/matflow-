import type { PostgrestError } from "@supabase/supabase-js";
import type { z } from "zod";

/** Uniform result for Server Actions consumed by useActionState. */
export type ActionState =
  | { status: "idle" }
  | { status: "success"; message?: string; data?: Record<string, unknown> }
  | { status: "error"; message: string; fieldErrors?: Record<string, string[] | undefined> };

export const idle: ActionState = { status: "idle" };

export function ok(message?: string, data?: Record<string, unknown>): ActionState {
  return { status: "success", message, data };
}

export function fail(message: string, fieldErrors?: Record<string, string[] | undefined>): ActionState {
  return { status: "error", message, fieldErrors };
}

export function fromZod(error: z.ZodError): ActionState {
  const fieldErrors: Record<string, string[]> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".") || "_";
    (fieldErrors[key] ??= []).push(issue.message);
  }
  return fail("Revise os campos destacados.", fieldErrors);
}

/** Human messages for the error codes raised by our SQL functions/policies. */
const DB_MESSAGES: Record<string, string> = {
  forbidden: "Você não tem permissão para esta ação.",
  slug_taken: "Este endereço já está em uso. Escolha outro.",
  rate_limited: "Muitas tentativas. Aguarde um pouco e tente novamente.",
  invalid_timezone: "Fuso horário inválido.",
  last_owner: "A academia precisa de pelo menos um proprietário ativo.",
  only_owner_can_change_owner: "Apenas proprietários podem alterar o papel de proprietário.",
  only_owner_can_invite_owner: "Apenas proprietários podem convidar proprietários.",
  invitation_invalid: "Convite inválido, expirado ou já utilizado.",
  invitation_email_mismatch: "Este convite foi enviado para outro e-mail. Entre com a conta correta.",
  plan_limit_students: "Limite de alunos do plano atingido. Faça upgrade para cadastrar mais.",
  feature_not_in_plan: "Este recurso não está incluído no plano atual.",
  user_link_via_invitation_only: "A ligação a uma conta é feita apenas por convite.",
  invalid_token: "Código QR inválido.",
  expired_token: "Este código QR expirou. Escaneie o código atual no telão.",
  not_member: "Você não faz parte desta academia.",
  no_student_profile: "Sua conta ainda não está ligada a um perfil de aluno nesta academia.",
  session_not_open: "O check-in para esta aula não está aberto agora.",
  app_checkin_disabled: "O check-in pelo aplicativo está desativado nesta academia.",
  registration_closed: "As inscrições para este evento estão encerradas.",
  event_not_found: "Evento não encontrado.",
  forbidden_student: "Você não pode agir por este aluno.",
  pairing_code_invalid: "Código de pareamento inválido ou expirado.",
  session_cancelled: "Esta aula foi cancelada.",
  degree_exceeds_rank_max: "O grau excede o máximo definido para esta faixa.",
  promotion_scope_mismatch: "Faixa incompatível com a modalidade.",
  staff_only_fields: "Apenas a equipe pode fixar ou aprovar publicações.",
  cannot_edit_others_post: "Não é possível editar a publicação de outra pessoa.",
  academy_scope_mismatch: "Os dados informados não pertencem a esta academia.",
  reason_required: "Informe o motivo.",
  invalid_range: "Intervalo de datas inválido.",
};

export function dbErrorMessage(error: PostgrestError | { message: string } | null | undefined, fallback = "Não foi possível concluir. Tente novamente.") {
  if (!error) return fallback;
  const code = Object.keys(DB_MESSAGES).find((k) => error.message?.includes(k));
  if (code) return DB_MESSAGES[code];
  if ("code" in error) {
    if (error.code === "42501") return DB_MESSAGES.forbidden;
    if (error.code === "23505") return "Já existe um registro com estes dados.";
    if (error.code === "23514") return "Algum valor está fora do formato permitido.";
  }
  console.error("[db]", error);
  return fallback;
}

/** FormData -> plain object, turning empty strings into undefined. */
export function formObject(fd: FormData) {
  const out: Record<string, string | string[] | undefined> = {};
  for (const key of new Set(fd.keys())) {
    const all = fd.getAll(key).filter((v): v is string => typeof v === "string");
    const values = all.map((v) => v.trim());
    out[key] = values.length > 1 ? values : values[0] === "" ? undefined : values[0];
  }
  return out;
}
