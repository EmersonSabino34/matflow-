"use client";

import { useState, useTransition } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, RefreshCw, ScanEye } from "lucide-react";
import type { ActionState } from "@/lib/actions";
import { cn } from "@/lib/utils";

const BUTTONS = [
  { type: "previous", label: "Anterior", icon: ChevronLeft },
  { type: "pause", label: "Pausar", icon: Pause },
  { type: "resume", label: "Retomar", icon: Play },
  { type: "next", label: "Próximo", icon: ChevronRight },
  { type: "reload", label: "Atualizar conteúdo", icon: RefreshCw },
  { type: "identify", label: "Identificar telão", icon: ScanEye },
] as const;

/** Remote control: commands reach the TV within ~5 seconds (heartbeat). */
export function RemoteControl({ send }: { send: (type: string) => Promise<ActionState> }) {
  const [pending, start] = useTransition();
  const [last, setLast] = useState<string | null>(null);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {BUTTONS.map(({ type, label, icon: Icon }) => (
        <button
          key={type}
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await send(type);
              setLast(r.status === "error" ? r.message : label);
            })
          }
          title={label}
          aria-label={label}
          className={cn("inline-flex size-10 items-center justify-center rounded-xl border border-line bg-surface transition hover:bg-surface-2 active:scale-95 disabled:opacity-50")}
        >
          <Icon className="size-4" />
        </button>
      ))}
      {last && <span className="ml-2 text-xs text-muted">Enviado: {last}</span>}
    </div>
  );
}
