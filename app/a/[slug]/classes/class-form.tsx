"use client";

import { useActionState, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { idle, type ActionState } from "@/lib/actions";
import { Field, FormMessage, Input, Select, StatefulForm, SubmitButton, Textarea } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { WEEKDAY_OPTIONS } from "@/lib/domain/labels";
import { More } from "@/components/ui/more";


const COLORS = ["#3355FF", "#16A36A", "#F2B33D", "#FF5A36", "#6A2C91", "#0EA5E9", "#E5484D", "#141414"];

export interface ClassValues {
  name?: string;
  description?: string | null;
  modality_id?: string | null;
  instructor_user_id?: string | null;
  unit_id?: string | null;
  age_group?: string;
  level?: string;
  capacity?: number | null;
  min_age?: number | null;
  max_age?: number | null;
  color?: string;
}

export function ClassForm({
  action,
  values,
  modalities,
  instructors,
  units,
  withSlots,
  submitLabel,
  moreOpen,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  values?: ClassValues;
  modalities: { id: string; name: string }[];
  instructors: { user_id: string; name: string }[];
  units: { id: string; name: string }[];
  withSlots: boolean;
  submitLabel: string;
  /** Expand the optional fields (e.g. when editing an existing class). */
  moreOpen?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, idle);
  const [color, setColor] = useState(values?.color ?? COLORS[0]);
  const [slots, setSlots] = useState([{ key: 1, weekday: 1, start: "19:00", end: "20:30" }]);

  return (
    <StatefulForm formAction={formAction} state={state} pending={pending} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Nome da turma *" name="name" state={state} className="sm:col-span-2">
          <Input id="name" name="name" required defaultValue={values?.name} placeholder="Ex.: Fundamentos adulto" />
        </Field>
        <Field label="Professor responsável" name="instructor_user_id" state={state}>
          <Select id="instructor_user_id" name="instructor_user_id" defaultValue={values?.instructor_user_id ?? ""}>
            <option value="">A definir</option>
            {instructors.map((i) => <option key={i.user_id} value={i.user_id}>{i.name}</option>)}
          </Select>
        </Field>
        <Field label="Público" name="age_group" state={state}>
          <Select id="age_group" name="age_group" defaultValue={values?.age_group ?? "adults"}>
            <option value="kids">Infantil</option>
            <option value="juniors">Juvenil</option>
            <option value="adults">Adulto</option>
            <option value="all">Todas as idades</option>
          </Select>
        </Field>
      </div>

      {withSlots && (
        <div className="space-y-3">
          <div>
            <div className="text-sm font-medium">Dias e horários</div>
            <p className="text-xs text-muted">A agenda é gerada sozinha a partir daqui.</p>
          </div>
          {slots.map((s, idx) => (
            <SlotRow
              key={s.key}
              weekday={s.weekday}
              start={s.start}
              end={s.end}
              onRemove={slots.length > 1 ? () => setSlots(slots.filter((_, i) => i !== idx)) : undefined}
            />
          ))}
          <Button type="button" variant="ghost" size="sm" onClick={() => setSlots([...slots, { key: Date.now(), weekday: 3, start: "19:00", end: "20:30" }])}>
            <Plus className="size-4" /> Adicionar outro dia
          </Button>
        </div>
      )}

      <More title="Mais opções" hint="Capacidade, nível, idades, cor e descrição." open={moreOpen}>
        <div className="grid gap-4 sm:grid-cols-2">
          {modalities.length > 1 ? (
            <Field label="Modalidade" name="modality_id" state={state}>
              <Select id="modality_id" name="modality_id" defaultValue={values?.modality_id ?? modalities[0]?.id ?? ""}>
                <option value="">—</option>
                {modalities.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </Select>
            </Field>
          ) : (
            <input type="hidden" name="modality_id" value={values?.modality_id ?? modalities[0]?.id ?? ""} />
          )}
          <Field label="Capacidade máxima" name="capacity" state={state} hint="Deixe em branco para sem limite.">
            <Input id="capacity" name="capacity" type="number" min={1} max={500} defaultValue={values?.capacity ?? ""} />
          </Field>
          <Field label="Nível técnico" name="level" state={state}>
            <Select id="level" name="level" defaultValue={values?.level ?? "all"}>
              <option value="beginner">Iniciante</option>
              <option value="intermediate">Intermediário</option>
              <option value="advanced">Avançado</option>
              <option value="all">Todos os níveis</option>
            </Select>
          </Field>
          {units.length > 1 ? (
            <Field label="Unidade" name="unit_id" state={state}>
              <Select id="unit_id" name="unit_id" defaultValue={values?.unit_id ?? units[0]?.id ?? ""}>
                <option value="">—</option>
                {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
              </Select>
            </Field>
          ) : (
            <input type="hidden" name="unit_id" value={values?.unit_id ?? units[0]?.id ?? ""} />
          )}
          <Field label="Idade mínima" name="min_age" state={state}>
            <Input id="min_age" name="min_age" type="number" min={0} max={120} defaultValue={values?.min_age ?? ""} />
          </Field>
          <Field label="Idade máxima" name="max_age" state={state}>
            <Input id="max_age" name="max_age" type="number" min={0} max={120} defaultValue={values?.max_age ?? ""} />
          </Field>
          <Field label="Cor na agenda" name="color" state={state} className="sm:col-span-2">
            <div className="flex flex-wrap gap-2">
              {COLORS.map((c) => (
                <button
                  type="button"
                  key={c}
                  onClick={() => setColor(c)}
                  aria-label={`Cor ${c}`}
                  aria-pressed={color === c}
                  className="size-8 rounded-full ring-offset-2 ring-offset-surface transition aria-pressed:ring-2 aria-pressed:ring-fg"
                  style={{ background: c }}
                />
              ))}
              <input type="hidden" name="color" value={color} />
            </div>
          </Field>
          <Field label="Descrição" name="description" state={state} className="sm:col-span-2">
            <Textarea id="description" name="description" defaultValue={values?.description ?? ""} />
          </Field>
        </div>
      </More>

      <FormMessage state={state} />
      <div className="flex justify-end">
        <SubmitButton pendingLabel="Salvando…">{submitLabel}</SubmitButton>
      </div>
    </StatefulForm>
  );
}

export function SlotRow({ weekday, start, end, onRemove }: { weekday: number; start: string; end: string; onRemove?: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select name="slot_weekday" defaultValue={weekday} aria-label="Dia da semana" className="min-w-36 flex-1">
        {WEEKDAY_OPTIONS.map((d) => <option key={d.v} value={d.v}>{d.l}</option>)}
      </Select>
      <div className="flex items-center gap-2">
        <Input name="slot_start" type="time" defaultValue={start} aria-label="Início" className="w-32" required />
        <span className="text-sm text-muted">às</span>
        <Input name="slot_end" type="time" defaultValue={end} aria-label="Término" className="w-32" required />
        {onRemove ? (
          <Button type="button" variant="ghost" size="sm" onClick={onRemove} aria-label="Remover horário"><Trash2 className="size-4" /></Button>
        ) : <span className="w-9" />}
      </div>
    </div>
  );
}
