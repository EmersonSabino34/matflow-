"use client";

import { useActionState, useMemo, useState } from "react";
import { idle, type ActionState } from "@/lib/actions";
import { CONSENT_LABELS, CONSENT_ORDER } from "@/lib/domain/consents";
import { Checkbox, Field, FormMessage, Input, Select, StatefulForm, SubmitButton } from "@/components/ui/form";
import { Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { Belt } from "@/components/belt";
import { More } from "@/components/ui/more";
import { Plus } from "lucide-react";

export interface StudentFormValues {
  full_name?: string;
  display_name?: string | null;
  birth_date?: string | null;
  email?: string | null;
  phone?: string | null;
  address?: string | null;
  emergency_contact_name?: string | null;
  emergency_contact_phone?: string | null;
  unit_id?: string | null;
  status?: string;
  enrolled_at?: string;
}

export interface RankOption {
  id: string;
  modality_id: string;
  name: string;
  audience: string;
  color_primary: string;
  color_secondary: string | null;
  bar_color: string | null;
  max_degrees: number;
  position: number;
}

export function StudentForm({
  action,
  mode,
  values,
  units,
  modalities,
  ranks,
  today,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  mode: "create" | "edit";
  values?: StudentFormValues;
  units: { id: string; name: string }[];
  modalities: { id: string; name: string }[];
  ranks: RankOption[];
  today: string;
}) {
  const [state, formAction, pending] = useActionState(action, idle);
  const [birth, setBirth] = useState(values?.birth_date ?? "");
  const [modality, setModality] = useState(modalities[0]?.id ?? "");
  const [rankId, setRankId] = useState("");
  const [degree, setDegree] = useState(0);
  const [addGuardian, setAddGuardian] = useState(false);

  const isMinor = useMemo(() => {
    if (!birth) return false;
    const [y, m, d] = birth.split("-").map(Number);
    const [ty, tm, td] = today.split("-").map(Number);
    let age = ty - y;
    if (tm < m || (tm === m && td < d)) age -= 1;
    return age < 18;
  }, [birth, today]);

  const modalityRanks = ranks.filter((r) => r.modality_id === modality).sort((a, b) => (a.audience === b.audience ? a.position - b.position : a.audience.localeCompare(b.audience)));
  const selectedRank = ranks.find((r) => r.id === rankId);

  const moreFields = ["display_name", "address", "emergency_contact_name", "emergency_contact_phone", "photo", "status", "enrolled_at", "unit_id"];
  const moreHasError = state.status === "error" && Object.keys(state.fieldErrors ?? {}).some((k) => moreFields.includes(k));
  const showGuardian = isMinor || addGuardian;

  return (
    <StatefulForm formAction={formAction} state={state} pending={pending} className="space-y-6">
      <Card>
        <CardHeader title="Dados do aluno" description={mode === "create" ? "Só o nome é obrigatório. O resto você pode completar depois." : undefined} />
        <CardBody className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome completo *" name="full_name" state={state} className="sm:col-span-2">
            <Input id="full_name" name="full_name" required defaultValue={values?.full_name} autoFocus={mode === "create"} />
          </Field>
          <Field label="Data de nascimento" name="birth_date" state={state} hint="Para menores de 18 anos, pedimos o responsável.">
            <Input id="birth_date" name="birth_date" type="date" max={today} value={birth} onChange={(e) => setBirth(e.target.value)} />
          </Field>
          <Field label="Telefone / WhatsApp" name="phone" state={state}>
            <Input id="phone" name="phone" type="tel" defaultValue={values?.phone ?? ""} />
          </Field>
          <Field label="E-mail" name="email" state={state} className="sm:col-span-2">
            <Input id="email" name="email" type="email" defaultValue={values?.email ?? ""} />
          </Field>

          {mode === "create" && modalities.length > 0 && (
            <div className="grid gap-4 sm:col-span-2 sm:grid-cols-3">
              {modalities.length > 1 ? (
                <Field label="Modalidade" name="modality_id" state={state}>
                  <Select id="modality_id" name="modality_id" value={modality} onChange={(e) => { setModality(e.target.value); setRankId(""); }}>
                    {modalities.map((m) => (
                      <option key={m.id} value={m.id}>{m.name}</option>
                    ))}
                  </Select>
                </Field>
              ) : (
                <input type="hidden" name="modality_id" value={modality} />
              )}
              <Field label="Faixa / nível" name="rank_id" state={state} hint="Se já treinava. Fica como graduação inicial." className={modalities.length > 1 ? undefined : "sm:col-span-2"}>
                <Select id="rank_id" name="rank_id" value={rankId} onChange={(e) => { setRankId(e.target.value); setDegree(0); }}>
                  <option value="">Iniciante / sem faixa registrada</option>
                  {modalityRanks.map((r) => (
                    <option key={r.id} value={r.id}>{r.name}{r.audience === "kids" ? " (infantil)" : ""}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Grau" name="degree" state={state}>
                <Select id="degree" name="degree" value={degree} onChange={(e) => setDegree(Number(e.target.value))} disabled={!selectedRank || selectedRank.max_degrees === 0}>
                  {Array.from({ length: (selectedRank?.max_degrees ?? 0) + 1 }).map((_, i) => (
                    <option key={i} value={i}>{i === 0 ? "Sem grau" : `${i}º grau`}</option>
                  ))}
                </Select>
              </Field>
              {selectedRank && (
                <div className="sm:col-span-3">
                  <Belt rank={selectedRank} degree={degree} maxDegrees={selectedRank.max_degrees} size="lg" />
                </div>
              )}
            </div>
          )}
        </CardBody>
      </Card>

      {mode === "create" && showGuardian && (
        <Card>
          <CardHeader
            title={isMinor ? "Responsável legal *" : "Responsável (opcional)"}
            description={isMinor ? "Aluno menor de idade: registre o responsável. Você poderá convidá-lo para o app depois." : undefined}
            action={!isMinor && <button type="button" className="text-sm text-muted hover:text-fg" onClick={() => setAddGuardian(false)}>Remover</button>}
          />
          <CardBody className="grid gap-4 sm:grid-cols-2">
            <Field label="Nome do responsável" name="guardian_name" state={state}>
              <Input id="guardian_name" name="guardian_name" required={isMinor} />
            </Field>
            <Field label="Parentesco" name="guardian_relationship" state={state}>
              <Input id="guardian_relationship" name="guardian_relationship" placeholder="Mãe, pai, tutor…" />
            </Field>
            <Field label="E-mail do responsável" name="guardian_email" state={state}>
              <Input id="guardian_email" name="guardian_email" type="email" />
            </Field>
            <Field label="Telefone do responsável" name="guardian_phone" state={state}>
              <Input id="guardian_phone" name="guardian_phone" type="tel" />
            </Field>
          </CardBody>
        </Card>
      )}
      {mode === "create" && !showGuardian && (
        <button type="button" onClick={() => setAddGuardian(true)} className="flex items-center gap-2 text-sm font-medium text-primary hover:underline">
          <Plus className="size-4" /> Adicionar responsável (opcional)
        </button>
      )}

      {mode === "create" && (
        <Card>
          <CardHeader
            title="Autorizações assinadas"
            description="Marque só o que foi autorizado por escrito na ficha de matrícula. Sem autorização, o aluno não aparece no telão nem para outros membros."
          />
          <CardBody className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              {CONSENT_ORDER.map((k) => (
                <Checkbox key={k} name={`consent_${k}`} label={CONSENT_LABELS[k].title} hint={CONSENT_LABELS[k].description} />
              ))}
            </div>
            <Field label="Assinado por" name="consent_by" state={state} hint="Nome de quem assinou (o próprio aluno adulto ou o responsável).">
              <Input id="consent_by" name="consent_by" />
            </Field>
          </CardBody>
        </Card>
      )}

      <More title="Mais informações (opcional)" hint="Apelido, endereço, contato de emergência, foto e matrícula." open={mode === "edit" || moreHasError}>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nome de exibição" name="display_name" state={state} hint="Como aparece no telão e na comunidade.">
            <Input id="display_name" name="display_name" defaultValue={values?.display_name ?? ""} />
          </Field>
          <Field label="Fotografia" name="photo" state={state} hint="JPG, PNG ou WebP até 5 MB.">
            <Input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" className="py-2" />
          </Field>
          <Field label="Contato de emergência" name="emergency_contact_name" state={state}>
            <Input id="emergency_contact_name" name="emergency_contact_name" defaultValue={values?.emergency_contact_name ?? ""} />
          </Field>
          <Field label="Telefone de emergência" name="emergency_contact_phone" state={state}>
            <Input id="emergency_contact_phone" name="emergency_contact_phone" type="tel" defaultValue={values?.emergency_contact_phone ?? ""} />
          </Field>
          <Field label="Endereço" name="address" state={state} className="sm:col-span-2">
            <Input id="address" name="address" defaultValue={values?.address ?? ""} />
          </Field>
          <Field label="Situação" name="status" state={state}>
            <Select id="status" name="status" defaultValue={values?.status ?? "active"}>
              <option value="active">Ativo</option>
              <option value="trial">Aula experimental</option>
              <option value="paused">Pausado</option>
              <option value="inactive">Inativo</option>
            </Select>
          </Field>
          <Field label="Data de matrícula" name="enrolled_at" state={state}>
            <Input id="enrolled_at" name="enrolled_at" type="date" required defaultValue={values?.enrolled_at ?? today} />
          </Field>
          {units.length > 1 ? (
            <Field label="Unidade" name="unit_id" state={state}>
              <Select id="unit_id" name="unit_id" defaultValue={values?.unit_id ?? units[0]?.id ?? ""}>
                <option value="">—</option>
                {units.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </Select>
            </Field>
          ) : (
            <input type="hidden" name="unit_id" value={values?.unit_id ?? units[0]?.id ?? ""} />
          )}
        </div>
      </More>

      <FormMessage state={state} />
      <div className="flex justify-end">
        <SubmitButton size="lg" pendingLabel="Salvando…">{mode === "create" ? "Cadastrar aluno" : "Salvar alterações"}</SubmitButton>
      </div>
    </StatefulForm>
  );
}
