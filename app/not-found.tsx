import { SearchX } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 text-center">
      <Logo />
      <SearchX className="mt-6 size-10 text-muted" />
      <h1 className="font-display text-4xl font-bold tracking-wide">Página não encontrada</h1>
      <p className="max-w-sm text-sm text-muted">O endereço não existe ou você não tem acesso a ele.</p>
      <ButtonLink href="/app" variant="secondary">Ir para o MATFLOW</ButtonLink>
    </main>
  );
}
