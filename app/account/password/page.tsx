import type { Metadata } from "next";
import { Logo } from "@/components/brand/logo";
import { NewPasswordForm } from "@/app/(auth)/forms";

export const metadata: Metadata = { title: "Nova senha" };

export default function NewPasswordPage() {
  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-12">
      <div className="w-full max-w-sm animate-rise">
        <Logo className="mb-10" />
        <h1 className="font-display text-4xl font-bold tracking-wide">Defina uma nova senha</h1>
        <p className="mt-1 mb-8 text-sm text-muted">Escolha uma senha forte que você não use em outros serviços.</p>
        <NewPasswordForm />
      </div>
    </main>
  );
}
