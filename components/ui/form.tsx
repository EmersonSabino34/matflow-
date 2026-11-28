"use client";

import { useFormStatus } from "react-dom";
import { createContext, useContext, useTransition, type ComponentProps, type ReactNode } from "react";
import { CircleAlert, CircleCheck, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { idle, type ActionState } from "@/lib/actions";

import { buttonClass } from "./button";

/**
 * Result of the enclosing Server Action form. Lets <Field> show field errors
 * without render-props (functions cannot be passed from Server Components).
 */
export const FormStateContext = createContext<ActionState>(idle);

/** Pending flag of the enclosing <StatefulForm> (consumed by <SubmitButton>). */
export const FormPendingContext = createContext(false);

/**
 * Form for Server Actions that does NOT clear the user's input on errors.
 * React 19 resets uncontrolled fields after every `action` submission; here the
 * submit is intercepted (keeping the clicked button's name/value) and run in a
 * transition instead. The `action` attribute stays for no-JS progressive enhancement.
 */
export function StatefulForm({
  formAction,
  state,
  pending,
  children,
  ...props
}: Omit<ComponentProps<"form">, "action" | "onSubmit"> & {
  formAction: (fd: FormData) => void;
  state: ActionState;
  pending: boolean;
}) {
  const [, startTransition] = useTransition();
  return (
    <form
      {...props}
      action={formAction}
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter;
        const fd = new FormData(e.currentTarget, submitter);
        startTransition(() => formAction(fd));
      }}
    >
      <FormStateContext value={state}>
        <FormPendingContext value={pending}>{children}</FormPendingContext>
      </FormStateContext>
    </form>
  );
}

const control =
  "w-full rounded-xl border border-line bg-surface px-3.5 text-sm text-fg shadow-[0_1px_0_rgb(0_0_0/0.02)] " +
  "placeholder:text-subtle transition-colors focus:border-primary focus:ring-4 focus:ring-[var(--ring)]/30 focus:outline-none " +
  "disabled:opacity-60 aria-[invalid=true]:border-danger";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input className={cn(control, "h-10", className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea className={cn(control, "min-h-24 py-2.5", className)} {...props} />;
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <select className={cn(control, "h-10 appearance-none bg-[length:16px] bg-[right_0.75rem_center] bg-no-repeat pr-9", className)}
      style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%238a92a6' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
      {...props}>
      {children}
    </select>
  );
}

export function Checkbox({ label, hint, className, ...props }: ComponentProps<"input"> & { label: ReactNode; hint?: ReactNode }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-3 text-sm", className)}>
      <input type="checkbox" className="mt-0.5 size-4 shrink-0 rounded accent-[var(--academy-primary)]" {...props} />
      <span>
        <span className="font-medium text-fg">{label}</span>
        {hint && <span className="mt-0.5 block text-muted">{hint}</span>}
      </span>
    </label>
  );
}

export function Field({
  label,
  name,
  hint,
  state,
  children,
  className,
}: {
  label: ReactNode;
  name?: string;
  hint?: ReactNode;
  state?: ActionState;
  children: ReactNode;
  className?: string;
}) {
  const ctxState = useContext(FormStateContext);
  const current = state ?? ctxState;
  const errors = name && current.status === "error" ? current.fieldErrors?.[name] : undefined;
  return (
    <div className={cn("space-y-1.5", className)}>
      <label htmlFor={name} className="block text-sm font-medium text-fg">
        {label}
      </label>
      {children}
      {errors?.length ? (
        <p className="text-xs text-danger" role="alert">
          {errors[0]}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted">{hint}</p>
      ) : null}
    </div>
  );
}

export function SubmitButton({
  children,
  pendingLabel,
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & {
  pendingLabel?: string;
  variant?: "primary" | "secondary" | "ghost" | "danger" | "gold";
  size?: "sm" | "md" | "lg";
}) {
  const { pending: nativePending } = useFormStatus();
  const contextPending = useContext(FormPendingContext);
  const pending = nativePending || contextPending;
  return (
    <button type="submit" disabled={pending || props.disabled} className={buttonClass(variant, size, className)} {...props}>
      {pending && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {pending && pendingLabel ? pendingLabel : children}
    </button>
  );
}

export function FormMessage({ state, className }: { state: ActionState; className?: string }) {
  if (state.status === "idle") return null;
  if (state.status === "success" && !state.message) return null;
  const isError = state.status === "error";
  return (
    <div
      role={isError ? "alert" : "status"}
      className={cn(
        "flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-sm animate-fade",
        isError
          ? "border-danger/30 bg-danger/8 text-danger"
          : "border-success/30 bg-success/8 text-success",
        className,
      )}
    >
      {isError ? <CircleAlert className="mt-0.5 size-4 shrink-0" /> : <CircleCheck className="mt-0.5 size-4 shrink-0" />}
      <span>{state.message}</span>
    </div>
  );
}
