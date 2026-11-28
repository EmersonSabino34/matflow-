import Link from "next/link";
import type { Metadata } from "next";
import { SignupForm } from "../forms";

export const metadata: Metadata = { title: "Criar conta" };

export default function SignupPage() {
  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-wide">Crie sua conta</h1>
      <p className="mt-1 mb-8 text-sm text-muted">
        Donos de academia começam um teste gratuito. Alunos e responsáveis recebem acesso por convite.
      </p>
      <SignupForm />
      <p className="mt-8 text-center text-sm text-muted">
        Já tem conta?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Entrar
        </Link>
      </p>
    </>
  );
}

