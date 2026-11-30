"use client";


import { useActionState, useState } from "react";
import { ShieldCheck, ShieldOff } from "lucide-react";
import { idle, type ActionState } from "@/lib/actions";
import { CONSENT_LABELS, CONSENT_ORDER, type ConsentType } from "@/lib/domain/consents";
import { FormMessage, Input, StatefulForm, SubmitButton } from "@/components/ui/form";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";


export interface ConsentState {
  granted: boolean;
  at: string;
  by: string;
}

/**
 * Grant / revoke consents. Each change appends a new entry to the ledger
 * (with who, when and how); nothing is overwritten.
 */
export function ConsentManager({
  action,
  current,
  locale,
  staffMode,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  current: Record<string, ConsentState | undefined>;
  locale: string;
  staffMode: boolean;
}) {
  return (
    <ul className="divide-y divide-line">
      {CONSENT_ORDER.map((type) => (
        <ConsentRow key={type} type={type} action={action} state={current[type]} locale={locale} staffMode={staffMode} />
      ))}
    </ul>
  );
}

function ConsentRow({
  type,
  action,
  state,
  locale,
  staffMode,
}: {
  type: ConsentType;
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  state?: ConsentState;
  locale: string;
  staffMode: boolean;
}) {
  const [result, formAction, pending] = useActionState(action, idle);
  const granted = state?.granted ?? false;
  // Staff record a written consent in two steps: open, then type who signed.
  const [recording, setRecording] = useState(false);
  const askName = staffMode && !granted;
  return (
    <li className="px-5 py-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-sm font-medium">
            {granted ? <ShieldCheck className="size-4 text-success" /> : <ShieldOff className="size-4 text-subtle" />}
            {CONSENT_LABELS[type].title}
          </div>
          <p className="text-xs text-muted">{CONSENT_LABELS[type].description}</p>
          <p className="mt-0.5 text-xs text-subtle">
            {state
              ? `${granted ? "Autorizado" : "Não autorizado"} por ${state.by} em ${new Intl.DateTimeFormat(locale, { dateStyle: "medium" }).format(new Date(state.at))}`
              : "Sem registro — tratado como não autorizado"}
          </p>
        </div>
        <StatefulForm formAction={formAction} state={result} pending={pending} className="flex shrink-0 flex-wrap items-center gap-2">
          <input type="hidden" name="type" value={type} />
          <input type="hidden" name="granted" value={granted ? "false" : "true"} />
          {askName && !recording ? (
            <Button type="button" size="sm" variant="secondary" onClick={() => setRecording(true)}>
              Registrar autorização
            </Button>
          ) : (
            <>
              {askName && (
                <Input name="granted_by_name" placeholder="Assinado por (nome)" className="h-8 w-44 text-xs" required autoFocus />
              )}
              <SubmitButton size="sm" variant={granted ? "secondary" : "primary"} className={cn(granted && "text-danger")}>
                {granted ? "Revogar" : askName ? "Salvar" : "Autorizar"}
              </SubmitButton>
              {askName && (
                <Button type="button" size="sm" variant="ghost" onClick={() => setRecording(false)}>
                  Cancelar
                </Button>
              )}
            </>
          )}
        </StatefulForm>
      </div>
      {result.status === "error" && <FormMessage state={result} className="mt-2" />}
    </li>
  );
}
