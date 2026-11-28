"use client";

import { useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";
import { idle, type ActionState } from "@/lib/actions";
import { FormMessage, StatefulForm, SubmitButton } from "@/components/ui/form";
import { cn } from "@/lib/utils";

/**
 * Small wrapper for Server Action forms: shows the result message, resets
 * the form on success and shares the state with nested <Field>s via context
 * (so Server Components can pass plain JSX children).
 */
export function ActionForm({
  action,
  children,
  submitLabel,
  submitVariant = "primary",
  submitSize = "md",
  className,
  resetOnSuccess = true,
  hidden,
  inline = false,
}: {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  children?: ReactNode;
  submitLabel: ReactNode;
  submitVariant?: "primary" | "secondary" | "ghost" | "danger" | "gold";
  submitSize?: "sm" | "md" | "lg";
  className?: string;
  resetOnSuccess?: boolean;
  hidden?: Record<string, string>;
  inline?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, idle);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.status === "success" && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);

  return (
    <StatefulForm ref={ref} formAction={formAction} state={state} pending={pending} className={cn(inline ? "flex flex-wrap items-end gap-2" : "space-y-3", className)}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <SubmitButton variant={submitVariant} size={submitSize}>{submitLabel}</SubmitButton>
      {!inline && <FormMessage state={state} />}
      {inline && <FormMessage state={state} className="w-full" />}
      {state.status === "success" && typeof state.data?.link === "string" && <CopyLink link={state.data.link} />}
    </StatefulForm>
  );
}

export function CopyLink({ link }: { link: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="flex w-full items-center gap-2 rounded-xl border border-line bg-surface-2 p-2">
      <code className="min-w-0 flex-1 truncate px-1 text-xs">{link}</code>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(link);
          setCopied(true);
          setTimeout(() => setCopied(false), 1800);
        }}
        className="inline-flex items-center gap-1 rounded-lg bg-surface px-2 py-1 text-xs font-medium shadow-card"
      >
        {copied ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
        {copied ? "Copiado" : "Copiar"}
      </button>
    </div>
  );
}
