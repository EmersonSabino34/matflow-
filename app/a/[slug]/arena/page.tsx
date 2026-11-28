import Link from "next/link";
import { nowMs } from "@/lib/time";
import type { Metadata } from "next";
import { ArrowDown, ArrowUp, ExternalLink, MonitorSmartphone, Trash2, Tv } from "lucide-react";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime } from "@/lib/format";
import { Badge, Card, CardBody, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import { FeatureGate } from "@/components/feature-gate";
import { RemoteControl } from "./remote";
import { addItem, claimDisplay, deleteItem, moveItem, revokeDisplay, sendCommand, updateDisplay, updateItem } from "./actions";

export const metadata: Metadata = { title: "MATFLOW Arena" };

const KIND_LABEL: Record<string, string> = {
  welcome: "Boas-vindas",
  schedule_today: "Aulas de hoje",
  birthdays: "Aniversariantes",
  recent_graduations: "Novas graduações",
  events: "Próximos eventos",
  announcement: "Aviso",
  community_photos: "Fotos aprovadas da comunidade",
  checkin_qr: "QR de check-in",
};

export default async function ArenaAdminPage({ params, searchParams }: PageProps<"/a/[slug]/arena">) {
  const { slug } = await params;
  const { code } = await searchParams;
  const ctx = await requireManager(slug);
  if (!ctx.features.has("arena")) return <FeatureGate slug={slug} feature="MATFLOW Arena" />;
  const supabase = await createClient();
  const [{ data: displays }, { data: playlist }, { data: units }] = await Promise.all([
    supabase.from("arena_displays").select("id, name, last_seen_at, revoked_at, effects_enabled, created_at").eq("academy_id", ctx.academy.id).is("revoked_at", null).order("created_at"),
    supabase.from("arena_playlists").select("id, name, items:arena_playlist_items(id, kind, duration_seconds, enabled, position, config)").eq("academy_id", ctx.academy.id).eq("is_default", true).maybeSingle(),
    supabase.from("units").select("id, name").eq("academy_id", ctx.academy.id),
  ]);
  const items = [...(playlist?.items ?? [])].sort((a, b) => a.position - b.position);
  const loc = { locale: ctx.academy.locale, timezone: ctx.academy.timezone };
  const now = nowMs();

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader
        title="MATFLOW Arena"
        description="O telão da academia: aniversários, graduações, agenda, avisos e check-in. Funciona em Smart TV, computador ou tablet com navegador."
        actions={<Link href="/arena" target="_blank" className={buttonClass("secondary", "sm")}><ExternalLink className="size-4" /> Abrir telão neste navegador</Link>}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader title="Telões conectados" />
          {(displays ?? []).length === 0 ? (
            <EmptyState icon={<Tv className="size-5" />} title="Nenhum telão conectado" description="Abra /arena no navegador da TV e digite o código exibido ao lado." />
          ) : (
            <ul className="divide-y divide-line">
              {displays!.map((d) => {
                const online = d.last_seen_at && now - new Date(d.last_seen_at).getTime() < 30_000;
                return (
                  <li key={d.id} className="space-y-3 px-5 py-4">
                    <div className="flex items-center gap-3">
                      <MonitorSmartphone className="size-5 text-muted" />
                      <div className="min-w-0 flex-1">
                        <div className="font-medium">{d.name}</div>
                        <div className="text-xs text-muted">{d.last_seen_at ? `Visto ${formatDateTime(d.last_seen_at, loc)}` : "Ainda não conectou"}</div>
                      </div>
                      <Badge tone={online ? "success" : "neutral"}>{online ? "Online" : "Offline"}</Badge>
                    </div>
                    <RemoteControl send={sendCommand.bind(null, slug, d.id)} />
                    <details>
                      <summary className="cursor-pointer text-xs text-muted">Configurar</summary>
                      <div className="mt-3 flex flex-wrap items-end gap-3">
                        <ActionForm action={updateDisplay.bind(null, slug)} hidden={{ display_id: d.id }} submitLabel="Salvar" submitSize="sm" submitVariant="secondary" inline resetOnSuccess={false}>
                          <Input name="name" defaultValue={d.name} className="h-9 w-44" required />
                          <Checkbox name="effects_enabled" defaultChecked={d.effects_enabled} label="Efeitos visuais" />
                        </ActionForm>
                        <ConfirmAction action={revokeDisplay.bind(null, slug)} fields={{ display_id: d.id }} trigger="Desconectar" triggerVariant="ghost" title={`Desconectar ${d.name}?`} description="O dispositivo perde o acesso imediatamente e volta para a tela de código." confirmLabel="Desconectar" />
                      </div>
                    </details>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card className="h-fit">
          <CardHeader title="Conectar telão" description="1. Na TV, abra o endereço /arena · 2. Digite aqui o código de 6 caracteres." />
          <CardBody>
            <ActionForm action={claimDisplay.bind(null, slug)} submitLabel="Conectar">
              <>
                <>
                  <Field label="Código exibido na TV" name="code">
                    <Input id="code" name="code" defaultValue={typeof code === "string" ? code : ""} maxLength={6} required className="h-12 font-mono text-2xl tracking-[0.3em] uppercase" autoComplete="off" />
                  </Field>
                  <Field label="Nome do telão" name="name"><Input id="name" name="name" placeholder="Ex.: TV do tatame" /></Field>
                  {(units ?? []).length > 1 && (
                    <Field label="Unidade" name="unit_id">
                      <Select id="unit_id" name="unit_id">{units!.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</Select>
                    </Field>
                  )}
                </>
              </>
            </ActionForm>
          </CardBody>
        </Card>
      </div>

      {playlist && (
        <Card>
          <CardHeader title="Playlist" description="Ordem e duração dos conteúdos. Slides sem conteúdo (ex.: nenhum aniversário) são pulados automaticamente." />
          <ul className="divide-y divide-line">
            {items.map((it, i) => {
              const cfg = (it.config ?? {}) as { title?: string; body?: string };
              return (
                <li key={it.id} className={`px-5 py-3 ${it.enabled ? "" : "opacity-60"}`}>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="w-6 text-center text-sm text-subtle tabular-nums">{i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-medium">{KIND_LABEL[it.kind]}{cfg.title ? `: ${cfg.title}` : ""}</div>
                      <div className="text-xs text-muted">{it.duration_seconds}s{!it.enabled && " · desativado"}</div>
                    </div>
                    <ActionForm action={moveItem.bind(null, slug)} hidden={{ item_id: it.id, dir: "up" }} submitLabel={<ArrowUp className="size-3.5" />} submitVariant="ghost" submitSize="sm" inline />
                    <ActionForm action={moveItem.bind(null, slug)} hidden={{ item_id: it.id, dir: "down" }} submitLabel={<ArrowDown className="size-3.5" />} submitVariant="ghost" submitSize="sm" inline />
                    <ConfirmAction action={deleteItem.bind(null, slug)} fields={{ item_id: it.id }} trigger={<Trash2 className="size-3.5" />} triggerVariant="ghost" title="Remover da playlist?" confirmLabel="Remover" />
                  </div>
                  <details className="mt-2 pl-9">
                    <summary className="cursor-pointer text-xs text-muted">Editar</summary>
                    <ActionForm action={updateItem.bind(null, slug)} hidden={{ item_id: it.id }} submitLabel="Salvar" submitSize="sm" resetOnSuccess={false} className="mt-2">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="text-sm">Duração (s) <Input name="duration_seconds" type="number" min={5} max={300} defaultValue={it.duration_seconds} className="ml-2 inline-block h-9 w-24" /></label>
                        <Checkbox name="enabled" defaultChecked={it.enabled} label="Ativo" />
                      </div>
                      {it.kind === "announcement" && (
                        <div className="space-y-2">
                          <Input name="title" defaultValue={cfg.title ?? ""} placeholder="Título" maxLength={120} />
                          <Textarea name="body" defaultValue={cfg.body ?? ""} placeholder="Texto" maxLength={600} />
                        </div>
                      )}
                    </ActionForm>
                  </details>
                </li>
              );
            })}
          </ul>
          <CardBody className="border-t border-line">
            <ActionForm action={addItem.bind(null, slug, playlist.id)} submitLabel="Adicionar à playlist" submitSize="sm" submitVariant="secondary">
              <>
                <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                  <Field label="Conteúdo" name="kind">
                    <Select id="kind" name="kind" defaultValue="announcement">
                      {Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </Select>
                  </Field>
                  <Field label="Duração (s)" name="duration_seconds"><Input id="duration_seconds" name="duration_seconds" type="number" min={5} max={300} defaultValue={15} /></Field>
                  <Field label="Título do aviso" name="title" className="sm:col-span-2" hint="Somente para avisos."><Input id="title" name="title" maxLength={120} /></Field>
                  <Field label="Texto do aviso" name="body" className="sm:col-span-2"><Textarea id="body" name="body" maxLength={600} /></Field>
                </div>
              </>
            </ActionForm>
          </CardBody>
        </Card>
      )}

      <Card className="p-5 text-sm text-muted">
        <strong className="text-fg">Privacidade:</strong> o telão mostra nomes, aniversários e graduações apenas de alunos com autorização “Exibição no telão”, e fotos apenas com “Uso de imagem”. Fotos da comunidade só aparecem após aprovação da equipe. Faltas e dados pessoais nunca são exibidos.
      </Card>
    </div>
  );
}
