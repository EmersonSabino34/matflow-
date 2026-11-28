import Link from "next/link";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import { nowMs } from "@/lib/time";
import type { Metadata } from "next";
import { CalendarRange, MapPin, Ticket } from "lucide-react";
import { getAcademyContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { EVENT_TYPE_LABEL } from "@/lib/domain/labels";
import { formatDateTime, formatMoney, todayIn } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { FeatureGate } from "@/components/feature-gate";
import { createEvent } from "./actions";

export const metadata: Metadata = { title: "Eventos" };

export default async function EventsPage({ params }: PageProps<"/a/[slug]/events">) {
  const { slug } = await params;
  const ctx = await getAcademyContext(slug);
  if (!ctx.features.has("events")) return <FeatureGate slug={slug} feature="Eventos" />;
  const supabase = await createClient();
  const { data: events } = await supabase
    .from("events")
    .select("id, title, type, starts_at, ends_at, location, capacity, price_cents, cancelled_at, registration_open, registrations:event_registrations(status)")
    .eq("academy_id", ctx.academy.id)
    .order("starts_at", { ascending: true });
  const now = nowMs();
  const upcoming = (events ?? []).filter((e) => new Date(e.ends_at ?? e.starts_at).getTime() >= now);
  const past = (events ?? []).filter((e) => new Date(e.ends_at ?? e.starts_at).getTime() < now).reverse();
  const loc = { locale: ctx.academy.locale, timezone: ctx.academy.timezone };
  const today = todayIn(ctx.academy.timezone);

  const EventCard = ({ e }: { e: NonNullable<typeof events>[number] }) => {
    const taken = e.registrations.filter((r) => r.status === "registered" || r.status === "attended").length;
    return (
      <Link href={`/a/${slug}/events/${e.id}`} className="block">
        <Card className={`p-4 transition hover:border-primary/40 ${e.cancelled_at ? "opacity-60" : ""}`}>
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="primary">{EVENT_TYPE_LABEL[e.type]}</Badge>
            {e.cancelled_at && <Badge tone="danger">Cancelado</Badge>}
            {!e.cancelled_at && !e.registration_open && <Badge>Inscrições encerradas</Badge>}
            {e.capacity && taken >= e.capacity && !e.cancelled_at && <Badge tone="warning">Lotado · lista de espera</Badge>}
          </div>
          <h3 className="mt-2 font-semibold">{e.title}</h3>
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
            <span className="inline-flex items-center gap-1"><CalendarRange className="size-4" />{formatDateTime(e.starts_at, loc)}</span>
            {e.location && <span className="inline-flex items-center gap-1"><MapPin className="size-4" />{e.location}</span>}
            <span>{taken}{e.capacity ? `/${e.capacity}` : ""} inscritos</span>
            {e.price_cents !== null && e.price_cents > 0 && <span>{formatMoney(e.price_cents, ctx.academy.currency, ctx.academy.locale)}</span>}
          </div>
        </Card>
      </Link>
    );
  };

  return (
    <div className="animate-rise">
      {ctx.isStaff && <SectionTabs tabs={sectionTabs(ctx, "community")} active={`/a/${slug}/events`} />}
      <PageHeader title="Eventos" description="Seminários, competições, graduações, treinos abertos e festas." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-3">
          {upcoming.length === 0 ? (
            <Card><EmptyState icon={<Ticket className="size-5" />} title="Nenhum evento futuro" /></Card>
          ) : (
            upcoming.map((e) => <EventCard key={e.id} e={e} />)
          )}
          {past.length > 0 && (
            <>
              <h2 className="pt-4 text-sm font-medium text-muted">Eventos anteriores</h2>
              {past.slice(0, 10).map((e) => <EventCard key={e.id} e={e} />)}
            </>
          )}
        </div>
        {ctx.isStaff && (
          <Card className="h-fit">
            <CardHeader title="Novo evento" description={`Horários no fuso da academia (${ctx.academy.timezone}).`} />
            <CardBody>
              <ActionForm action={createEvent.bind(null, slug)} submitLabel="Criar evento">
                <>
                  <div className="space-y-3">
                    <Field label="Título" name="title"><Input id="title" name="title" required /></Field>
                    <Field label="Tipo" name="type">
                      <Select id="type" name="type" defaultValue="seminar">
                        {Object.entries(EVENT_TYPE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                      </Select>
                    </Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Início" name="starts_at"><Input id="starts_at" name="starts_at" type="datetime-local" min={`${today}T00:00`} required /></Field>
                      <Field label="Término" name="ends_at"><Input id="ends_at" name="ends_at" type="datetime-local" /></Field>
                    </div>
                    <Field label="Local" name="location"><Input id="location" name="location" /></Field>
                    <div className="grid grid-cols-2 gap-3">
                      <Field label="Vagas" name="capacity" hint="Vazio = sem limite"><Input id="capacity" name="capacity" type="number" min={1} /></Field>
                      <Field label={`Valor (${ctx.academy.currency})`} name="price" hint="Informativo"><Input id="price" name="price" type="number" min={0} step="0.01" /></Field>
                    </div>
                    <Field label="Prazo de inscrição" name="registration_deadline"><Input id="registration_deadline" name="registration_deadline" type="datetime-local" /></Field>
                    <Field label="Descrição" name="description"><Textarea id="description" name="description" /></Field>
                    <Checkbox name="registration_open" defaultChecked label="Inscrições abertas" />
                  </div>
                </>
              </ActionForm>
              <p className="mt-3 text-xs text-subtle">Pagamento online de eventos chega com o módulo financeiro (Fase 2). O valor aqui é apenas informativo.</p>
            </CardBody>
          </Card>
        )}
      </div>
    </div>
  );
}
