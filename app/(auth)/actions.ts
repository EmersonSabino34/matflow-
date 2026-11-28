"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { publicEnv } from "@/lib/env";
import { fail, fromZod, ok, type ActionState } from "@/lib/actions";
import { safeNextPath } from "@/lib/utils";

const email = z.email("Informe um e-mail válido.").trim().toLowerCase();
const password = z.string().min(8, "A senha deve ter pelo menos 8 caracteres.").max(72, "Senha muito longa.");

export async function signIn(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ email, password: z.string().min(1, "Informe a senha.") }).safeParse({
    email: fd.get("email"),
    password: fd.get("password"),
  });
  if (!parsed.success) return fromZod(parsed.error);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") return fail("Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.");
    if (error.status === 429) return fail("Muitas tentativas. Aguarde alguns minutos.");
    return fail("E-mail ou senha incorretos.");
  }
  redirect(safeNextPath(fd.get("next")));
}

export async function signUp(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({
      full_name: z.string().trim().min(2, "Informe seu nome.").max(120),
      email,
      password,
      accept: z.literal("on", { error: "É necessário aceitar os termos e a política de privacidade." }),
    })
    .safeParse({ full_name: fd.get("full_name"), email: fd.get("email"), password: fd.get("password"), accept: fd.get("accept") });
  if (!parsed.success) return fromZod(parsed.error);

  const next = safeNextPath(fd.get("next"), "/onboarding");
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name },
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/confirm?next=${encodeURIComponent(next)}`,
    },
  });
  if (error) {
    if (error.code === "weak_password") return fail("Senha fraca. Use letras, números e símbolos.");
    if (error.status === 429) return fail("Muitas tentativas. Aguarde alguns minutos.");
    return fail("Não foi possível criar a conta. Verifique os dados e tente novamente.");
  }
  // With e-mail confirmation enabled there is no session yet.
  if (!data.session) {
    return ok("Conta criada! Enviamos um link de confirmação para o seu e-mail.");
  }
  redirect(next);
}

export async function requestPasswordReset(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z.object({ email }).safeParse({ email: fd.get("email") });
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  await supabase.auth.resetPasswordForEmail(parsed.data.email, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_APP_URL}/auth/confirm?next=/account/password`,
  });
  // Same answer whether or not the account exists (no user enumeration).
  return ok("Se existir uma conta com este e-mail, enviaremos um link para redefinir a senha.");
}

export async function updatePassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const parsed = z
    .object({ password, confirm: z.string() })
    .refine((v) => v.password === v.confirm, { message: "As senhas não coincidem.", path: ["confirm"] })
    .safeParse({ password: fd.get("password"), confirm: fd.get("confirm") });
  if (!parsed.success) return fromZod(parsed.error);
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) return fail("Não foi possível atualizar a senha. Abra novamente o link recebido por e-mail.");
  return ok("Senha atualizada com sucesso.");
}
