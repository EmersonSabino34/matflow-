import { SearchX } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <EmptyState
      icon={<SearchX className="size-5" />}
      title="Página não encontrada"
      description="O conteúdo não existe ou você não tem acesso a ele."
      action={<ButtonLink href="/app" variant="secondary">Voltar às minhas academias</ButtonLink>}
    />
  );
}
