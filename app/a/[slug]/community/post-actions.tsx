"use client";

import { useOptimistic, useTransition } from "react";
import { Heart } from "lucide-react";
import type { ActionState } from "@/lib/actions";
import { cn } from "@/lib/utils";

export function ReactionButton({ count, mine, toggle }: { count: number; mine: boolean; toggle: () => Promise<ActionState> }) {
  const [optimistic, setOptimistic] = useOptimistic({ count, mine }, (s) => ({ count: s.count + (s.mine ? -1 : 1), mine: !s.mine }));
  const [, start] = useTransition();
  return (
    <button
      onClick={() =>
        start(async () => {
          setOptimistic(null);
          await toggle();
        })
      }
      aria-pressed={optimistic.mine}
      className={cn("inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-sm transition", optimistic.mine ? "text-ember-500" : "text-muted hover:bg-surface-2")}
    >
      <Heart className={cn("size-4", optimistic.mine && "fill-current")} />
      Oss{optimistic.count > 0 && <span className="tabular-nums">· {optimistic.count}</span>}
    </button>
  );
}
