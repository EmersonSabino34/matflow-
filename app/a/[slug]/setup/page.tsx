import Link from "next/link";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import type { Metadata } from "next";
import { ArrowRight, CheckCircle2, Circle } from "lucide-react";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getSetupSteps } from "@/lib/domain/setup";
import { Card, PageHeader } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Primeiros passos" };

export default async function SetupPage({ params }: PageProps<"/a/[slug]/setup">) {
  const { slug } = await params;
  const ctx = await requireManager(slug);
  const supabase = await createClient();
  const steps = await getSetupSteps(supabase, ctx);
  const done = steps.filter((s) => s.done).length;

  return (
    <div className="animate-rise">
      <SectionTabs tabs={sectionTabs(ctx, "settings")} active={`/a/${slug}/setup`} />
    <div className="mx-auto max-w-2xl">
      <PageHeader eyebrow="Configuração inicial" title="Primeiros passos" description={`${done} de ${steps.length} concluídos`} />
      <div className="mb-6 h-2 overflow-hidden rounded-full bg-surface-2">
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${(done / steps.length) * 100}%` }} />
      </div>
      <Card>
        <ol className="divide-y divide-line">
          {steps.map((s, i) => (
            <li key={i}>
              <Link href={s.href} className="flex items-center gap-4 px-5 py-4 hover:bg-surface-2/60">
                {s.done ? <CheckCircle2 className="size-6 shrink-0 text-success" /> : <Circle className="size-6 shrink-0 text-line-strong" />}
                <div className="min-w-0 flex-1">
                  <div className={cn("font-medium", s.done && "text-muted line-through decoration-1")}>{s.title}</div>
                  <div className="text-sm text-muted">{s.text}</div>
                </div>
                <ArrowRight className="size-4 text-subtle" />
              </Link>
            </li>
          ))}
        </ol>
      </Card>
    </div>
    </div>
  );
}
