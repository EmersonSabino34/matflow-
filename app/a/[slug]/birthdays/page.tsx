import type { Metadata } from "next";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import { Cake } from "lucide-react";
import { getAcademyContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { formatCalendarDate } from "@/lib/format";
import { BUCKETS, signPaths } from "@/lib/storage";
import { Avatar, Badge, Card, EmptyState, PageHeader } from "@/components/ui/primitives";
import { FeatureGate } from "@/components/feature-gate";

export const metadata: Metadata = { title: "Aniversários" };

export default async function BirthdaysPage({ params }: PageProps<"/a/[slug]/birthdays">) {
  const { slug } = await params;
  const ctx = await getAcademyContext(slug);
  if (!ctx.features.has("birthdays")) return <FeatureGate slug={slug} feature="Aniversários" />;
  const supabase = await createClient();
  const { data } = await supabase.rpc("academy_birthdays", { p_academy: ctx.academy.id, p_days: 60 });
  const list = data ?? [];
  const photos = await signPaths(supabase, BUCKETS.studentPhotos, list.map((b) => b.photo_path));

  const groups = new Map<string, typeof list>();
  for (const b of list) {
    const key = b.next_birthday.slice(0, 7);
    groups.set(key, [...(groups.get(key) ?? []), b]);
  }

  return (
    <div className="animate-rise">
      {ctx.isStaff && <SectionTabs tabs={sectionTabs(ctx, "community")} active={`/a/${slug}/birthdays`} />}
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title="Aniversários"
        description={ctx.isStaff ? "Próximos 60 dias. Somente alunos com autorização aparecem para outros membros e no telão." : "Próximos 60 dias."}
      />
      {list.length === 0 ? (
        <Card><EmptyState icon={<Cake className="size-5" />} title="Nenhum aniversário nos próximos 60 dias" description={ctx.isStaff ? "Datas de nascimento são preenchidas no cadastro do aluno." : undefined} /></Card>
      ) : (
        <div className="space-y-6">
          {[...groups.entries()].map(([month, items]) => (
            <section key={month}>
              <h2 className="mb-2 text-sm font-medium text-muted capitalize">{formatCalendarDate(`${month}-01`, ctx.academy.locale, { month: "long", year: "numeric" })}</h2>
              <Card>
                <ul className="divide-y divide-line">
                  {items.map((b) => (
                    <li key={b.student_id} className={`flex items-center gap-4 px-5 py-3 ${b.days_until === 0 ? "bg-gold-400/10" : ""}`}>
                      <div className="w-12 text-center">
                        <div className="font-display text-2xl leading-none font-bold">{Number(b.next_birthday.slice(8))}</div>
                        <div className="text-[11px] text-muted uppercase">{formatCalendarDate(b.next_birthday, ctx.academy.locale, { weekday: "short" })}</div>
                      </div>
                      <Avatar name={b.full_name} src={b.photo_path ? photos.get(b.photo_path) : null} size={40} />
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-medium">{b.display_name ?? b.full_name}</div>
                        {b.turning !== null && <div className="text-xs text-muted">Completa {b.turning} anos</div>}
                      </div>
                      {b.days_until === 0 ? <Badge tone="gold">Hoje 🎉</Badge> : b.days_until === 1 ? <Badge>Amanhã</Badge> : <span className="text-xs text-subtle">em {b.days_until} dias</span>}
                    </li>
                  ))}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </div>
    </div>
  );
}
