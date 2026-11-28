"use client";

import { useActionState, useState } from "react";
import { idle } from "@/lib/actions";
import { slugify } from "@/lib/utils";
import { COUNTRY_PRESETS, CURRENCIES, LOCALES, type CountryCode } from "@/lib/domain/locales";
import { MODALITY_LABELS, RANK_TEMPLATES, type ModalityKind } from "@/lib/domain/ranks";
import { Field, FormMessage, Input, Select, StatefulForm, SubmitButton } from "@/components/ui/form";
import { createAcademy } from "./actions";

export function OnboardingForm({ timezones, appHost }: { timezones: string[]; appHost: string }) {
  const [state, action, pending] = useActionState(createAcademy, idle);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [country, setCountry] = useState<CountryCode>("PT");
  const preset = COUNTRY_PRESETS[country];
  const [timezone, setTimezone] = useState<string>(preset.timezone);
  const [currency, setCurrency] = useState<string>(preset.currency);
  const [locale, setLocale] = useState<string>(preset.locale);
  const [modality, setModality] = useState<ModalityKind>("bjj");

  return (
    <StatefulForm formAction={action} state={state} pending={pending} className="space-y-6">
      <section className="space-y-4">
        <Field label="Nome da academia" name="name" state={state}>
          <Input
            id="name"
            name="name"
            required
            autoFocus
            value={name}
            placeholder="Ex.: Equipe Fluxo Jiu-Jitsu"
            onChange={(e) => {
              setName(e.target.value);
              if (!slugTouched) setSlug(slugify(e.target.value));
            }}
          />
        </Field>
        <Field label="Endereço no MATFLOW" name="slug" state={state} hint={`${appHost}/a/${slug || "sua-academia"}`}>
          <Input
            id="slug"
            name="slug"
            required
            value={slug}
            pattern="[a-z0-9][a-z0-9-]{1,46}[a-z0-9]"
            onChange={(e) => {
              setSlugTouched(true);
              setSlug(slugify(e.target.value));
            }}
          />
        </Field>
      </section>

      <section className="grid gap-4 sm:grid-cols-2">
        <Field label="País" name="country" state={state}>
          <Select
            id="country"
            name="country"
            value={country}
            onChange={(e) => {
              const c = e.target.value as CountryCode;
              setCountry(c);
              setTimezone(COUNTRY_PRESETS[c].timezone);
              setCurrency(COUNTRY_PRESETS[c].currency);
              setLocale(COUNTRY_PRESETS[c].locale);
            }}
          >
            {Object.entries(COUNTRY_PRESETS).map(([code, p]) => (
              <option key={code} value={code}>
                {p.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Fuso horário" name="timezone" state={state}>
          <Select id="timezone" name="timezone" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
            {timezones.map((tz) => (
              <option key={tz} value={tz}>
                {tz.replaceAll("_", " ")}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Moeda" name="currency" state={state}>
          <Select id="currency" name="currency" value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </Select>
        </Field>
        <Field label="Idioma e formato" name="locale" state={state}>
          <Select id="locale" name="locale" value={locale} onChange={(e) => setLocale(e.target.value)}>
            {LOCALES.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </Select>
        </Field>
      </section>

      <section className="space-y-3">
        <Field label="Modalidade principal" name="modality" state={state} hint="Você pode adicionar outras modalidades depois.">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(Object.keys(MODALITY_LABELS) as ModalityKind[]).map((k) => (
              <label
                key={k}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2.5 text-sm transition has-checked:border-primary has-checked:bg-primary/8 has-checked:text-primary"
              >
                <input type="radio" name="modality" value={k} checked={modality === k} onChange={() => setModality(k)} className="sr-only" />
                {MODALITY_LABELS[k]}
              </label>
            ))}
          </div>
        </Field>
        <p className="rounded-xl bg-surface-2 px-3.5 py-2.5 text-xs text-muted">
          Sistema de graduação inicial: <strong className="text-fg">{RANK_TEMPLATES[modality].label}</strong> —{" "}
          {RANK_TEMPLATES[modality].ranks.length} níveis editáveis.
        </p>
      </section>

      <FormMessage state={state} />
      <SubmitButton size="lg" className="w-full" pendingLabel="Criando academia…">
        Criar academia e iniciar teste gratuito
      </SubmitButton>
    </StatefulForm>
  );
}
