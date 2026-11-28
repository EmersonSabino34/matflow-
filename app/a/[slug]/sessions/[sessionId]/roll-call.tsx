"use client";

import { StatefulForm } from "@/components/ui/form";
import { useActionState, useState } from "react";
import { Check, CircleSlash, FileText } from "lucide-react";
import { idle, type ActionState } from "@/lib/actions";
import { Avatar, Badge } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface RosterRow {
  student_id: string;
  name: string;
  photo: string | null;
  enrolled: boolean;
  status: string | null;
  method: string | null;
  checked_in_at: string | null;
  justification: string | null;
}

const METHOD: Record<string, string> = {
  qr_academy: "QR academia",
  qr_session: "QR aula",
  app: "App",
  instructor: "Professor",
  manual: "Manual",
};

export function RollCall({
  rows,
  action,
  disabled,
  timeFormatter,
}: {
  rows: RosterRow[];
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  disabled: boolean;
  timeFormatter: { locale: string; timezone: string };
}) {
  return (
    <ul className="divide-y divide-line">
      {rows.map((r) => (
        <Row key={r.student_id} row={r} action={action} disabled={disabled} fmt={timeFormatter} />
      ))}
    </ul>
  );
}

function Row({ row, action, disabled, fmt }: { row: RosterRow; action: RollCallAction; disabled: boolean; fmt: { locale: string; timezone: string } }) {
  const [state, formAction, pending] = useActionState(action, idle);
  const [justify, setJustify] = useState(false);
  const status = row.status;

  return (
    <li className={cn("px-4 py-3 transition-opacity sm:px-5", pending && "opacity-60")}>
      <div className="flex items-center gap-3">
        <Avatar name={row.name} src={row.photo} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="truncate text-sm font-medium">{row.name}</span>
            {!row.enrolled && <Badge>Visitante</Badge>}
            {status === "pending" && <Badge tone="primary">Aguardando confirmação</Badge>}
          </div>
          <div className="text-xs text-muted">
            {row.method && row.checked_in_at
              ? `${METHOD[row.method]} · ${new Intl.DateTimeFormat(fmt.locale, { timeZone: fmt.timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(row.checked_in_at))}`
              : "Ainda sem registro"}
            {row.justification && ` · ${row.justification}`}
          </div>
        </div>
        <StatefulForm formAction={formAction} state={state} pending={pending} className="flex shrink-0 items-center gap-1">
          <input type="hidden" name="student_id" value={row.student_id} />
          <StatusButton name="present" current={status} label="Presente" icon={<Check className="size-4" />} tone="success" disabled={disabled} />
          <StatusButton name="absent" current={status} label="Falta" icon={<CircleSlash className="size-4" />} tone="danger" disabled={disabled} />
          <button
            type="button"
            onClick={() => setJustify((v) => !v)}
            disabled={disabled}
            className={cn(
              "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition disabled:opacity-50",
              status === "excused" ? "border-warning bg-warning/15 text-warning" : "border-line text-muted hover:bg-surface-2",
            )}
            aria-label="Falta justificada"
            title="Falta justificada"
          >
            <FileText className="size-4" />
            <span className="hidden md:inline">Justificar</span>
          </button>
        </StatefulForm>
      </div>
      {justify && (
        <StatefulForm formAction={formAction} state={state} pending={pending} className="mt-2 flex gap-2 pl-12">
          <input type="hidden" name="student_id" value={row.student_id} />
          <input type="hidden" name="status" value="excused" />
          <input name="justification" placeholder="Motivo (opcional)" maxLength={300} className="h-9 flex-1 rounded-lg border border-line bg-surface px-3 text-sm" />
          <button className="rounded-lg bg-warning px-3 text-sm font-medium text-white" onClick={() => setTimeout(() => setJustify(false), 0)}>Justificar</button>
        </StatefulForm>
      )}
      {state.status === "error" && <p className="mt-1 pl-12 text-xs text-danger">{state.message}</p>}
    </li>
  );
}

type RollCallAction = (prev: ActionState, fd: FormData) => Promise<ActionState>;

function StatusButton({ name, current, label, icon, tone, disabled }: { name: string; current: string | null; label: string; icon: React.ReactNode; tone: "success" | "danger"; disabled: boolean }) {
  const active = current === name;
  return (
    <button
      type="submit"
      name="status"
      value={name}
      disabled={disabled}
      aria-pressed={current === name}
      aria-label={label}
      title={label}
      className={cn(
        "inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border px-2.5 text-sm font-medium transition disabled:opacity-50",
        active
          ? tone === "success" ? "border-success bg-success text-white" : "border-danger bg-danger text-white"
          : "border-line text-muted hover:bg-surface-2",
      )}
    >
      {icon}
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}
