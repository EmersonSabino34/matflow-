"use client";

import { useActionState, useMemo, useState } from "react";
import { Search } from "lucide-react";
import { idle, type ActionState } from "@/lib/actions";
import { FormMessage, StatefulForm, SubmitButton } from "@/components/ui/form";

export function StudentPicker({
  action,
  students,
  capacityLeft,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  students: { id: string; name: string }[];
  capacityLeft: number | null;
}) {
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [state, formAction, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result.status === "success") setSelected(new Set());
    return result;
  }, idle);

  const filtered = useMemo(() => students.filter((s) => s.name.toLowerCase().includes(q.toLowerCase())).slice(0, 60), [students, q]);
  const over = capacityLeft !== null && selected.size > capacityLeft;

  if (students.length === 0) return <p className="text-sm text-muted">Todos os alunos ativos já estão nesta turma.</p>;

  return (
    <StatefulForm formAction={formAction} state={state} pending={pending} className="space-y-3">
      <div className="text-sm font-medium">Matricular alunos</div>
      <div className="relative">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-subtle" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar aluno" className="h-9 w-full rounded-xl border border-line bg-surface pr-3 pl-9 text-sm focus:border-primary focus:outline-none" />
      </div>
      <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-line p-1.5">
        {filtered.map((s) => (
          <label key={s.id} className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2">
            <input
              type="checkbox"
              name="student_id"
              value={s.id}
              checked={selected.has(s.id)}
              onChange={(e) => {
                const next = new Set(selected);
                if (e.target.checked) next.add(s.id);
                else next.delete(s.id);
                setSelected(next);
              }}
              className="accent-[var(--academy-primary)]"
            />
            {s.name}
          </label>
        ))}
        {filtered.length === 0 && <p className="px-2 py-1.5 text-sm text-muted">Nenhum resultado.</p>}
      </div>
      {over && <p className="text-xs text-warning">A seleção excede as {capacityLeft} vagas restantes da turma.</p>}
      <FormMessage state={state} />
      <SubmitButton size="sm" disabled={selected.size === 0 || over}>Matricular {selected.size > 0 ? `(${selected.size})` : ""}</SubmitButton>
    </StatefulForm>
  );
}
