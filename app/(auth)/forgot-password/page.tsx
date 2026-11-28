import Link from "next/link";
import type { Metadata } from "next";
import { ForgotPasswordForm } from "../forms";

export const metadata: Metadata = { title: "Recuperar senha" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-wide">Recuperar senha</h1>
      <p className="mt-1 mb-8 text-sm text-muted">Enviaremos um link para você criar uma nova senha.</p>
      <ForgotPasswordForm />
      <p className="mt-8 text-center text-sm text-muted">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Voltar ao login
        </Link>
      </p>
    </>
  );
}
