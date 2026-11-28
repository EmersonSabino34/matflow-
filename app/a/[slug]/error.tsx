"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/primitives";

export default function TenantError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <EmptyState
      icon={<TriangleAlert className="size-5" />}
      title="Algo deu errado"
      description={`Não foi possível carregar esta página. ${error.digest ? `Código: ${error.digest}` : ""}`}
      action={<Button onClick={reset} variant="secondary">Tentar novamente</Button>}
    />
  );
}
