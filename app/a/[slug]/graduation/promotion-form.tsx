"use client";

import { useActionState, useMemo, useRef, useState } from "react";
import { idle, type ActionState } from "@/lib/actions";
import { Field, FormMessage, Input, Select, StatefulForm, SubmitButton, Textarea } from "@/components/ui/form";
import { Belt } from "@/components/belt";
import type { RankOption } from "../students/student-form";

export interface CurrentRankInfo {
  student_id: string;
  modality_id: string;
  rank_id: string;
  degree: number;
}

export function PromotionForm({
  action,
  students,
  modalities,
  ranks,
  current,
  today,
  preselect,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  students: { id: string; name: string }[];
  modalities: { id: string; name: string }[];
  ranks: RankOption[];
  current: CurrentRankInfo[];
  today: string;
  preselect?: string;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [student, setStudent] = useState(preselect ?? "");
  const [modality, setModality] = useState(modalities[0]?.id ?? "");
  const [rankId, setRankId] = useState(() => suggestFor(current, ranks, preselect ?? "", modalities[0]?.id ?? "").rankId);
  const [degree, setDegree] = useState(() => suggestFor(current, ranks, preselect ?? "", modalities[0]?.id ?? "").degree);
  const cur = current.find((c) => c.student_id === student && c.modality_id === modality);

  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result.status === "success") {
      formRef.current?.reset();
      setStudent("");
      setRankId("");
      setDegree(0);
    }
    return result;
  }, idle);

  function select(studentId: string, modalityId: string) {
    setStudent(studentId);
    setModality(modalityId);
    const s = suggestFor(current, ranks, studentId, modalityId);
    setRankId(s.rankId);
    setDegree(s.degree);
  }

  const options = useMemo(
    () => ranks.filter((r) => r.modality_id === modality).sort((a, b) => (a.audience === b.audience ? a.position - b.position : a.audience.localeCompare(b.audience))),
    [ranks, modality],
  );
  const rank = ranks.find((r) => r.id === rankId);
  const currentRank = cur ? ranks.find((r) => r.id === cur.rank_id) : undefined;

  return (
    <StatefulForm ref={formRef} formAction={formAction} state={state} pending={pending} className="space-y-4">
      <Field label="Aluno" name="student_id" state={state}>
        <Select id="student_id" name="student_id" value={student} onChange={(e) => select(e.target.value, modality)} required>
          <option value="" disabled>Selecione</option>
          {students.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </Field>
      <div className="grid grid-cols-2 gap-3">
        {modalities.length > 1 ? (
          <Field label="Modalidade" name="modality_id" state={state}>
            <Select id="modality_id" name="modality_id" value={modality} onChange={(e) => select(student, e.target.value)}>
              {modalities.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </Select>
          </Field>
        ) : (
          <input type="hidden" name="modality_id" value={modality} />
        )}
        <Field label="Data" name="promoted_at" state={state} className={modalities.length > 1 ? undefined : "col-span-2"}>
          <Input id="promoted_at" name="promoted_at" type="date" defaultValue={today} max={today} required />
        </Field>
      </div>
      {currentRank && cur && (
        <div className="flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">
          Atual: <Belt rank={currentRank} degree={cur.degree} maxDegrees={currentRank.max_degrees} size="sm" /> {currentRank.name}{cur.degree ? ` · ${cur.degree}º grau` : ""}
        </div>
      )}
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="Nova faixa" name="rank_id" state={state}>
          <Select id="rank_id" name="rank_id" value={rankId} onChange={(e) => { setRankId(e.target.value); setDegree(0); }} required>
            <option value="" disabled>Selecione</option>
            {options.map((r) => <option key={r.id} value={r.id}>{r.name}{r.audience === "kids" ? " (infantil)" : ""}</option>)}
          </Select>
        </Field>
        <Field label="Grau" name="degree" state={state}>
          <Select id="degree" name="degree" value={degree} onChange={(e) => setDegree(Number(e.target.value))}>
            {Array.from({ length: (rank?.max_degrees ?? 0) + 1 }).map((_, i) => (
              <option key={i} value={i}>{i === 0 ? "—" : `${i}º`}</option>
            ))}
          </Select>
        </Field>
      </div>
      {rank && <Belt rank={rank} degree={degree} maxDegrees={rank.max_degrees} size="lg" />}
      <Field label="Mensagem / observação" name="notes" state={state} hint="Visível para o aluno e responsáveis no passaporte.">
        <Textarea id="notes" name="notes" maxLength={1000} />
      </Field>
      <FormMessage state={state} />
      <SubmitButton className="w-full" pendingLabel="Registrando…">Confirmar graduação</SubmitButton>
      <p className="text-center text-xs text-subtle">A graduação só é registrada com a sua confirmação.</p>
    </StatefulForm>
  );
}

/** Natural next step (next degree, or the next rank) — only a suggestion; the instructor decides. */
function suggestFor(current: CurrentRankInfo[], ranks: RankOption[], studentId: string, modalityId: string) {
  const c = current.find((x) => x.student_id === studentId && x.modality_id === modalityId);
  const r = c ? ranks.find((x) => x.id === c.rank_id) : undefined;
  if (!c || !r) return { rankId: "", degree: 0 };
  if (c.degree < r.max_degrees) return { rankId: r.id, degree: c.degree + 1 };
  const next = ranks
    .filter((x) => x.modality_id === r.modality_id && x.audience === r.audience && x.position > r.position)
    .sort((a, b) => a.position - b.position)[0];
  return { rankId: next?.id ?? r.id, degree: 0 };
}
