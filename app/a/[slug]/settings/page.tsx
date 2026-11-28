import Link from "next/link";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import type { Metadata } from "next";
import { Printer } from "lucide-react";
import { requireManager } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { brandingUrl } from "@/lib/storage";
import { CURRENCIES, LOCALES } from "@/lib/domain/locales";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { Checkbox, Field, Input, Select, Textarea } from "@/components/ui/form";
import { buttonClass } from "@/components/ui/button";
import { addUnit, updateIdentity, updateRegional, updateRules } from "./actions";

export const metadata: Metadata = { title: "Configurações" };

export default async function SettingsPage({ params }: PageProps<"/a/[slug]/settings">) {
  const { slug } = await params;
  const ctx = await requireManager(slug);
  const a = ctx.academy;
  const s = (a.settings ?? {}) as Record<string, unknown>;
  const supabase = await createClient();
  const { data: units } = await supabase.from("units").select("id, name, address, city, is_primary").eq("academy_id", a.id).order("is_primary", { ascending: false });
  const logo = brandingUrl(a.logo_path);
  const cover = brandingUrl(a.cover_path);
  const timezones = Intl.supportedValuesOf("timeZone");

  return (
    <div className="animate-rise">
      <SectionTabs tabs={sectionTabs(ctx, "settings")} active={`/a/${slug}/settings`} />
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Configurações" description={`Endereço da academia: /a/${a.slug}`} />

      <Card>
        <CardHeader title="Identidade visual" description="Nome, logotipo, cores e mensagem exibidos no app e no telão." />
        <CardBody>
          <ActionForm action={updateIdentity.bind(null, slug)} submitLabel="Salvar identidade" resetOnSuccess={false}>
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nome da academia" name="name"><Input id="name" name="name" defaultValue={a.name} required /></Field>
                <Field label="Razão social (opcional)" name="legal_name"><Input id="legal_name" name="legal_name" defaultValue={a.legal_name ?? ""} /></Field>
                <Field label="Cor principal" name="brand_primary"><Input id="brand_primary" name="brand_primary" type="color" defaultValue={a.brand_primary} className="p-1" /></Field>
                <Field label="Cor de destaque" name="brand_accent"><Input id="brand_accent" name="brand_accent" type="color" defaultValue={a.brand_accent} className="p-1" /></Field>
                <Field label="Logotipo" name="logo" hint="Quadrado, PNG/JPG/WebP até 5 MB.">
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {logo && <img src={logo} alt="" className="size-12 rounded-xl object-cover ring-1 ring-line" />}
                    <Input id="logo" name="logo" type="file" accept="image/png,image/jpeg,image/webp" className="py-2" />
                  </div>
                </Field>
                <Field label="Imagem de capa" name="cover" hint="Horizontal, usada no telão.">
                  <div className="flex items-center gap-3">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {cover && <img src={cover} alt="" className="h-12 w-20 rounded-xl object-cover ring-1 ring-line" />}
                    <Input id="cover" name="cover" type="file" accept="image/png,image/jpeg,image/webp" className="py-2" />
                  </div>
                </Field>
                <Field label="Mensagem da academia" name="welcome_message" className="sm:col-span-2" hint="Aparece no painel e na tela de boas-vindas do telão.">
                  <Textarea id="welcome_message" name="welcome_message" defaultValue={a.welcome_message ?? ""} maxLength={500} />
                </Field>
              </div>
            </>
          </ActionForm>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Regras de presença e comunidade" />
        <CardBody>
          <ActionForm action={updateRules.bind(null, slug)} submitLabel="Salvar regras" resetOnSuccess={false}>
            <>
              <div className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Check-in abre (min antes da aula)" name="checkin_minutes_before">
                    <Input id="cmb" name="checkin_minutes_before" type="number" min={0} max={180} defaultValue={Number(s.checkin_minutes_before ?? 30)} />
                  </Field>
                  <Field label="Check-in fecha (min após o término)" name="checkin_minutes_after">
                    <Input id="cma" name="checkin_minutes_after" type="number" min={0} max={180} defaultValue={Number(s.checkin_minutes_after ?? 15)} />
                  </Field>
                </div>
                <Checkbox name="checkin_requires_confirmation" defaultChecked={s.checkin_requires_confirmation === true} label="Check-in por QR exige confirmação do professor" hint="A presença fica 'aguardando' até o professor confirmar na chamada." />
                <Checkbox name="static_qr_enabled" defaultChecked={s.static_qr_enabled !== false} label="Permitir QR fixo impresso" hint="Prático para a recepção, mas pode ser fotografado. O QR do telão muda a cada 30 s." />
                <Checkbox name="app_checkin_enabled" defaultChecked={s.app_checkin_enabled === true} label="Permitir check-in pelo app sem QR" hint="Menos seguro: o aluno pode marcar presença sem estar na academia." />
                <Checkbox name="community_members_can_post" defaultChecked={s.community_members_can_post !== false} label="Alunos e responsáveis podem publicar no mural" />
              </div>
            </>
          </ActionForm>
          <Link href={`/a/${slug}/settings/qr`} className={`${buttonClass("secondary", "sm")} mt-4`}>
            <Printer className="size-4" /> Imprimir QR da academia
          </Link>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Região" description="Afeta horários, datas e moeda exibidos para toda a academia." />
        <CardBody>
          <ActionForm action={updateRegional.bind(null, slug)} submitLabel="Salvar região" resetOnSuccess={false}>
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Fuso horário" name="timezone">
                  <Select id="timezone" name="timezone" defaultValue={a.timezone}>
                    {timezones.map((tz) => <option key={tz} value={tz}>{tz.replaceAll("_", " ")}</option>)}
                  </Select>
                </Field>
                <Field label="Idioma e formato" name="locale">
                  <Select id="locale" name="locale" defaultValue={a.locale}>{LOCALES.map((l) => <option key={l}>{l}</option>)}</Select>
                </Field>
                <Field label="Moeda" name="currency">
                  <Select id="currency" name="currency" defaultValue={a.currency}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</Select>
                </Field>
              </div>
            </>
          </ActionForm>
        </CardBody>
      </Card>

      <Card>
        <CardHeader title="Unidades" />
        <ul className="divide-y divide-line">
          {(units ?? []).map((u) => (
            <li key={u.id} className="px-5 py-3 text-sm">
              <span className="font-medium">{u.name}</span>
              {u.is_primary && <span className="ml-2 text-xs text-muted">principal</span>}
              {(u.address || u.city) && <div className="text-xs text-muted">{[u.address, u.city].filter(Boolean).join(" · ")}</div>}
            </li>
          ))}
        </ul>
        <CardBody className="border-t border-line">
          <ActionForm action={addUnit.bind(null, slug)} submitLabel="Adicionar unidade" submitSize="sm" submitVariant="secondary" inline>
            <Input name="name" placeholder="Nome" required className="w-44" />
            <Input name="address" placeholder="Endereço" className="w-56" />
            <Input name="city" placeholder="Cidade" className="w-36" />
          </ActionForm>
        </CardBody>
      </Card>
    </div>
    </div>
  );
}
