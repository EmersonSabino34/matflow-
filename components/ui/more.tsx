import type { ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Collapsible block for optional or rarely used fields. Inputs inside stay in
 * the form when collapsed, so defaults are still submitted.
 */
export function More({
  title,
  hint,
  open,
  children,
  className,
}: {
  title: ReactNode;
  hint?: ReactNode;
  open?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <details open={open} className={cn("group rounded-[var(--radius-card)] border border-line bg-surface shadow-card", className)}>
      <summary className="flex cursor-pointer list-none items-center gap-3 px-5 py-4 select-none [&::-webkit-details-marker]:hidden">
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-fg">{title}</div>
          {hint && <div className="mt-0.5 text-sm text-muted">{hint}</div>}
        </div>
        <ChevronDown className="size-4 shrink-0 text-muted transition-transform group-open:rotate-180" />
      </summary>
      <div className="border-t border-line p-5">{children}</div>
    </details>
  );
}
