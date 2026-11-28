import Link from "next/link";
import type { Metadata } from "next";
import { Award, Trash2 } from "lucide-react";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getAcademyReference } from "@/lib/domain/academy-data";
import { MODALITY_LABELS } from "@/lib/domain/ranks";
import { formatCalendarDate, todayIn } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { Belt } from "@/components/belt";
import { FeatureGate } from "@/components/feature-gate";
import { More } from "@/components/ui/more";
import { PromotionForm } from "./promotion-form";
import { addModality, addRank, deletePromotion, deleteRank, recordPromotion, updateRank } from "./actions";

export const metadata: Metadata = { title: "Graduação" };

const AUDIENCE: Record<string, string> = { adult: "Adulto", kids: "Infantil", all: "Geral" };

export default async function GraduationPage({ params, searchParams }: PageProps<"/a/[slug]/graduation">) {
  const { slug } = await params;
  const { student: preselect } = await searchParams;
  const ctx = await requireStaff(slug);
  if (!ctx.features.has("graduation")) return <FeatureGate slug={slug} feature="Graduação" />;
  const supabase = await createClient();
  const [ref, { data: students }, { data: readiness }, { data: recent }] = await Promise.all([
    getAcademyReference(supabase, ctx.academy.id),
    supabase.from("students").select("id, full_name").eq("academy_id", ctx.academy.id).in("status", ["active", "trial"]).order("full_name"),
    supabase.rpc("graduation_readiness", { p_academy: ctx.academy.id }),
    supabase
      .from("promotions")
      .select("id, promoted_at, degree, is_initial, student:students(id, full_name), rank:ranks(name, color_primary, color_secondary, bar_color, max_degrees), modality:modalities(name)")
      .eq("academy_id", ctx.academy.id)
      .eq("is_initial", false)
      .order("promoted_at", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(25),
  ]);
  const today = todayIn(ctx.academy.timezone);
  const ready = (readiness ?? []).filter(
    (r) => (r.min_months !== null || r.min_classes !== null) && (r.min_months === null || r.months_in_rank >= r.min_months) && (r.min_classes === null || r.classes_since >= r.min_classes),
  );

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader title="Graduação" description="Registre faixas e graus. O sistema mostra quem já cumpre os requisitos — a decisão é sempre do professor." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <Card className="h-fit">
          <CardHeader title="Registrar graduação" />
          <CardBody>
            {ref.modalities.length === 0 ? (
              <p className="text-sm text-muted">Adicione uma modalidade em “Configurar faixas e modalidades”, abaixo, para começar.</p>
            ) : (
              <PromotionForm
                action={recordPromotion.bind(null, slug)}
                students={(students ?? []).map((s) => ({ id: s.id, name: s.full_name }))}
                modalities={ref.modalities}
                ranks={ref.ranks}
                current={(readiness ?? []).map((r) => ({ student_id: r.student_id, modality_id: r.modality_id, rank_id: r.rank_id, degree: r.degree }))}
                today={today}
                preselect={typeof preselect === "string" ? preselect : undefined}
              />
            )}
          </CardBody>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Atendem aos requisitos mínimos" description="Indicativo, com base no tempo na faixa e nas aulas desde a última graduação. Configure os requisitos em cada faixa." />
            {ready.length === 0 ? (
              <EmptyState title="Nenhum aluno atinge os requisitos configurados" description="Defina tempo mínimo e/ou aulas mínimas em “Configurar faixas e modalidades”, abaixo." />
            ) : (
              <ul className="divide-y divide-line">
                {ready.map((r) => (
                  <li key={`${r.student_id}-${r.modality_id}`} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <Belt rank={{ name: r.rank_name, color_primary: r.color_primary, color_secondary: r.color_secondary, bar_color: r.bar_color }} degree={r.degree} maxDegrees={r.max_degrees} size="sm" />
                    <div className="min-w-0 flex-1">
                      <Link href={`/a/${slug}/students/${r.student_id}`} className="font-medium hover:text-primary">{r.full_name}</Link>
                      <div className="text-xs text-muted">{r.modality_name} · {r.months_in_rank} meses na faixa · {r.classes_since} aulas</div>
                    </div>
                    <Link href={`/a/${slug}/graduation?student=${r.student_id}`} className="text-xs font-medium text-primary">Avaliar →</Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card>
            <CardHeader title="Graduações recentes" />
            {(recent ?? []).length === 0 ? (
              <EmptyState icon={<Award className="size-5" />} title="Nenhuma graduação registrada" />
            ) : (
              <ul className="divide-y divide-line">
                {recent!.map((p) => (
                  <li key={p.id} className="flex items-center gap-3 px-5 py-2.5 text-sm">
                    {p.rank && <Belt rank={p.rank} degree={p.degree} maxDegrees={p.rank.max_degrees} size="sm" />}
                    <div className="min-w-0 flex-1">
                      <span className="font-medium">{p.student?.full_name}</span>
                      <span className="text-muted"> · {p.rank?.name}{p.degree ? ` ${p.degree}º grau` : ""}</span>
                    </div>
                    <span className="text-xs text-subtle">{formatCalendarDate(p.promoted_at, ctx.academy.locale, { dateStyle: "short" })}</span>
                    {ctx.isManager && (
                      <ConfirmAction
                        action={deletePromotion.bind(null, slug)}
                        fields={{ promotion_id: p.id }}
                        trigger={<Trash2 className="size-3.5" />}
                        triggerVariant="ghost"
                        title="Remover este registro de graduação?"
                        description="Use apenas para corrigir lançamentos errados. A remoção fica registrada na auditoria."
                        confirmLabel="Remover"
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>

      <More
        title={ctx.isManager ? "Configurar faixas e modalidades" : "Sistema de faixas"}
        hint={ctx.isManager ? "Cores, graus, tempo mínimo e aulas mínimas de cada faixa. Normalmente só se ajusta uma vez." : "Faixas, graus e requisitos de cada modalidade."}
        open={ref.modalities.length === 0}
      >
        <div className="space-y-6">
          {ref.modalities.map((m) => {
            const list = ref.ranks.filter((r) => r.modality_id === m.id);
            const audiences = [...new Set(list.map((r) => r.audience))];
            return (
              <Card key={m.id}>
                <CardHeader title={`Sistema de graduação · ${m.name}`} description={`${list.length} níveis`} />
                {audiences.map((aud) => (
                  <div key={aud}>
                    <div className="bg-surface-2/60 px-5 py-1.5 text-xs font-medium tracking-wider text-muted uppercase">{AUDIENCE[aud]}</div>
                    <ul className="divide-y divide-line">
                      {list.filter((r) => r.audience === aud).map((r) => (
                        <li key={r.id} className="px-5 py-3">
                          <details className="group">
                            <summary className="flex cursor-pointer list-none items-center gap-3 text-sm">
                              <Belt rank={r} degree={0} size="sm" />
                              <span className="flex-1 font-medium">{r.name}</span>
                              <span className="hidden text-xs text-muted sm:inline">
                                {r.max_degrees} graus{r.min_months !== null ? ` · ${r.min_months} meses` : ""}{r.min_classes !== null ? ` · ${r.min_classes} aulas` : ""}{r.min_age !== null ? ` · ${r.min_age}+ anos` : ""}
                              </span>
                              {ctx.isManager && <Badge className="group-open:hidden">Editar</Badge>}
                            </summary>
                            {ctx.isManager && (
                              <div className="mt-3 space-y-3 rounded-xl border border-line p-4">
                                <ActionForm action={updateRank.bind(null, slug)} submitLabel="Salvar faixa" submitSize="sm" resetOnSuccess={false} hidden={{ id: r.id }}>
                                  <>
                                    <div className="grid gap-3 sm:grid-cols-4">
                                      <Field label="Nome" name="name" className="sm:col-span-2"><Input name="name" defaultValue={r.name} required /></Field>
                                      <Field label="Cor principal" name="color_primary"><Input name="color_primary" type="color" defaultValue={r.color_primary} className="p-1" /></Field>
                                      <Field label="Graus máximos" name="max_degrees"><Input name="max_degrees" type="number" min={0} max={10} defaultValue={r.max_degrees} /></Field>
                                      <div className="space-y-2 sm:col-span-2">
                                        <Checkbox name="has_secondary" defaultChecked={Boolean(r.color_secondary)} label="Faixa com duas cores" />
                                        <Input name="color_secondary" type="color" defaultValue={r.color_secondary ?? "#ffffff"} className="w-20 p-1" />
                                      </div>
                                      <div className="space-y-2 sm:col-span-2">
                                        <Checkbox name="has_bar" defaultChecked={Boolean(r.bar_color)} label="Barra para graus (ponteira)" />
                                        <Input name="bar_color" type="color" defaultValue={r.bar_color ?? "#111111"} className="w-20 p-1" />
                                      </div>
                                      <Field label="Tempo mínimo (meses)" name="min_months"><Input name="min_months" type="number" min={0} defaultValue={r.min_months ?? ""} /></Field>
                                      <Field label="Aulas mínimas" name="min_classes"><Input name="min_classes" type="number" min={0} defaultValue={r.min_classes ?? ""} /></Field>
                                      <Field label="Idade mínima" name="min_age"><Input name="min_age" type="number" min={0} defaultValue={r.min_age ?? ""} /></Field>
                                      <Field label="Idade máxima" name="max_age"><Input name="max_age" type="number" min={0} defaultValue={r.max_age ?? ""} /></Field>
                                      <Field label="Critérios técnicos" name="requirements" className="sm:col-span-4"><Textarea name="requirements" defaultValue={r.requirements ?? ""} placeholder="Técnicas, comportamento, avaliações…" /></Field>
                                    </div>
                                  </>
                                </ActionForm>
                                <ConfirmAction
                                  action={deleteRank.bind(null, slug)}
                                  fields={{ rank_id: r.id }}
                                  trigger={<><Trash2 className="size-3.5" /> Remover faixa</>}
                                  triggerVariant="ghost"
                                  title={`Remover a faixa ${r.name}?`}
                                  description="Só é possível remover faixas que nunca foram usadas."
                                  confirmLabel="Remover"
                                />
                              </div>
                            )}
                          </details>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
                {ctx.isManager && (
                  <CardBody className="border-t border-line">
                    <ActionForm action={addRank.bind(null, slug)} submitLabel="Adicionar faixa" submitSize="sm" submitVariant="secondary" hidden={{ modality_id: m.id }} inline>
                      <Input name="name" placeholder="Nome da faixa" required className="w-48" />
                      <Select name="audience" defaultValue={audiences[0] ?? "all"} className="w-32">
                        <option value="adult">Adulto</option>
                        <option value="kids">Infantil</option>
                        <option value="all">Geral</option>
                      </Select>
                      <Input name="color_primary" type="color" defaultValue="#3355ff" className="w-14 p-1" aria-label="Cor" />
                    </ActionForm>
                  </CardBody>
                )}
              </Card>
            );
          })}

          {ctx.isManager && (
            <Card>
              <CardHeader title="Adicionar modalidade" description="Começa com um modelo de graduação que você pode editar." />
              <CardBody>
                <ActionForm action={addModality.bind(null, slug)} submitLabel="Adicionar" submitSize="sm" inline>
                  <Select name="kind" className="w-48">
                    {Object.entries(MODALITY_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                  </Select>
                  <Input name="name" placeholder="Nome (opcional)" className="w-48" />
                </ActionForm>
              </CardBody>
            </Card>
          )}
        </div>
      </More>
    </div>
  );
}
