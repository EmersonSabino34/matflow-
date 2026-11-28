import { Lock } from "lucide-react";
import { ButtonLink } from "@/components/ui/button";
import { Card, EmptyState } from "@/components/ui/primitives";

/** Shown when the academy's plan (or expired trial) does not include a feature. */
export function FeatureGate({ slug, feature }: { slug: string; feature: string }) {
  return (
    <Card>
      <EmptyState
        icon={<Lock className="size-5" />}
        title={`${feature} não está disponível no plano atual`}
        description="O teste gratuito pode ter terminado ou o plano contratado não inclui este módulo."
        action={<ButtonLink href={`/a/${slug}/billing`}>Ver planos</ButtonLink>}
      />
    </Card>
  );
}
