import Link from "next/link";
import type { Metadata } from "next";
import { LoginForm } from "../forms";

export const metadata: Metadata = { title: "Entrar" };

export default function LoginPage() {
  return (
    <>
      <h1 className="font-display text-4xl font-bold tracking-wide">Bem-vindo de volta</h1>
      <p className="mt-1 mb-8 text-sm text-muted">Entre para acessar sua academia.</p>
      <LoginForm />
      <p className="mt-8 text-center text-sm text-muted">
        Ainda não tem conta?{" "}
        <Link href="/signup" className="font-medium text-primary hover:underline">
          Criar conta
        </Link>
      </p>
    </>
  );
}

