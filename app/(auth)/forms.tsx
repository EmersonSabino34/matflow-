"use client";

import Link from "next/link";
import { Suspense, useActionState } from "react";
import { useSearchParams } from "next/navigation";
import { idle } from "@/lib/actions";
import { Checkbox, Field, FormMessage, Input, StatefulForm, SubmitButton } from "@/components/ui/form";
import { requestPasswordReset, signIn, signUp, updatePassword } from "./actions";

/**
 * Hidden `next` field read from the URL on the client. It lives in its own
 * Suspense boundary so the visible inputs are never remounted (typed text
 * is never lost while the page hydrates).
 */
function NextParam() {
  const value = useSearchParams().get("next") ?? "";
  return <input type="hidden" name="next" value={value} />;
}

function NextField() {
  return (
    <Suspense fallback={null}>
      <NextParam />
    </Suspense>
  );
}

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, idle);
  return (
    <StatefulForm formAction={action} state={state} pending={pending} className="space-y-4">
      <NextField />
      <Field label="E-mail" name="email" state={state}>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <Field label="Senha" name="password" state={state}>
        <Input id="password" name="password" type="password" autoComplete="current-password" required />
      </Field>
      <div className="flex justify-end">
        <Link href="/forgot-password" className="text-sm text-muted hover:text-fg">
          Esqueci a senha
        </Link>
      </div>
      <FormMessage state={state} />
      <SubmitButton className="w-full" size="lg" pendingLabel="Entrando…">
        Entrar
      </SubmitButton>
    </StatefulForm>
  );
}

export function SignupForm() {
  const [state, action, pending] = useActionState(signUp, idle);
  if (state.status === "success") return <FormMessage state={state} />;
  return (
    <StatefulForm formAction={action} state={state} pending={pending} className="space-y-4">
      <NextField />
      <Field label="Nome completo" name="full_name" state={state}>
        <Input id="full_name" name="full_name" autoComplete="name" required autoFocus />
      </Field>
      <Field label="E-mail" name="email" state={state}>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Senha" name="password" state={state} hint="Mínimo de 8 caracteres.">
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label="" name="accept" state={state}>
        <Checkbox
          name="accept"
          required
          label="Aceito os termos de uso e a política de privacidade"
          hint="Seus dados são tratados conforme o RGPD/LGPD."
        />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="w-full" size="lg" pendingLabel="Criando conta…">
        Criar conta
      </SubmitButton>
    </StatefulForm>
  );
}

export function ForgotPasswordForm() {
  const [state, action, pending] = useActionState(requestPasswordReset, idle);
  return (
    <StatefulForm formAction={action} state={state} pending={pending} className="space-y-4">
      <Field label="E-mail" name="email" state={state}>
        <Input id="email" name="email" type="email" autoComplete="email" required autoFocus />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="w-full" size="lg" pendingLabel="Enviando…">
        Enviar link
      </SubmitButton>
    </StatefulForm>
  );
}

export function NewPasswordForm() {
  const [state, action, pending] = useActionState(updatePassword, idle);
  return (
    <StatefulForm formAction={action} state={state} pending={pending} className="space-y-4">
      <Field label="Nova senha" name="password" state={state} hint="Mínimo de 8 caracteres.">
        <Input id="password" name="password" type="password" autoComplete="new-password" minLength={8} required />
      </Field>
      <Field label="Confirmar senha" name="confirm" state={state}>
        <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="w-full" size="lg" pendingLabel="Salvando…">
        Salvar nova senha
      </SubmitButton>
      {state.status === "success" && (
        <Link href="/app" className="block text-center text-sm text-primary">
          Ir para o MATFLOW →
        </Link>
      )}
    </StatefulForm>
  );
}
