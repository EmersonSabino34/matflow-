"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { CircleCheckBig, Clock, Loader2, TriangleAlert } from "lucide-react";
import type { CheckinResult } from "@/lib/domain/checkin";
import { Avatar } from "@/components/ui/primitives";
import { Button, ButtonLink } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { performCheckin } from "./actions";

interface Person {
  id: string;
  name: string;
  photo: string | null;
}

export function CheckinClient({
  token,
  people,
  academySlug,
  locale,
  timezone,
}: {
  token: string;
  people: Person[];
  academySlug: string;
  locale: string;
  timezone: string;
}) {
  const [selected, setSelected] = useState(people[0]?.id);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<CheckinResult | { error: string } | null>(null);
  const time = (iso: string) => new Intl.DateTimeFormat(locale, { timeZone: timezone, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
  const person = people.find((p) => p.id === selected);

  const run = (sessionId?: string) =>
    start(async () => {
      setResult(await performCheckin({ token, studentId: people.length > 1 ? selected : undefined, sessionId }));
    });

  if (result && "result" in result && (result.result === "ok" || result.result === "already")) {
    const ok = result.result === "ok";
    const pendingConfirm = result.attendance_status === "pending";
    return (
      <div className="text-center animate-rise">
        <div className={cn("mx-auto flex size-24 items-center justify-center rounded-full", ok ? "bg-success/15 text-success" : "bg-primary/15 text-primary")}>
          {pendingConfirm ? <Clock className="size-12" /> : <CircleCheckBig className="size-12" />}
        </div>
        <h1 className="mt-6 font-display text-4xl font-bold tracking-wide">{ok ? "Oss! Presença registrada" : "Presença já registrada"}</h1>
        <p className="mt-2 text-muted">
          {person?.name}
          {pendingConfirm && " · aguardando confirmação do professor"}
        </p>
        <div className="mt-8 flex flex-col gap-2">
          {people.length > 1 && (
            <Button variant="secondary" onClick={() => setResult(null)}>Registrar outra pessoa</Button>
          )}
          <ButtonLink href={`/a/${academySlug}`} variant="ghost">Ir para a academia</ButtonLink>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-rise">
      <h1 className="font-display text-4xl font-bold tracking-wide">Check-in</h1>
      <p className="mt-1 text-sm text-muted">Confirme a presença no treino de agora.</p>

      {people.length > 1 && (
        <div className="mt-6 space-y-2" role="radiogroup" aria-label="Quem está treinando?">
          {people.map((p) => (
            <button
              key={p.id}
              role="radio"
              aria-checked={selected === p.id}
              onClick={() => setSelected(p.id)}
              className={cn("flex w-full items-center gap-3 rounded-2xl border p-3 text-left transition", selected === p.id ? "border-primary bg-primary/8" : "border-line bg-surface")}
            >
              <Avatar name={p.name} src={p.photo} size={40} />
              <span className="font-medium">{p.name}</span>
            </button>
          ))}
        </div>
      )}

      {result && "result" in result && result.result === "choose_session" && (
        <div className="mt-6 space-y-2">
          <p className="text-sm font-medium">Há mais de uma aula agora. Qual é a sua?</p>
          {result.sessions.map((s) => (
            <Button key={s.session_id} variant="secondary" className="w-full justify-between" onClick={() => run(s.session_id)} disabled={pending}>
              <span>{s.class_name}</span>
              <span className="text-muted tabular-nums">{time(s.starts_at)}–{time(s.ends_at)}</span>
            </Button>
          ))}
        </div>
      )}

      {result && "result" in result && result.result === "no_session" && (
        <Notice>Não há aula aberta para check-in neste momento. O check-in abre pouco antes do início da aula.</Notice>
      )}
      {result && "error" in result && <Notice>{result.error}</Notice>}

      {!(result && "result" in result && result.result === "choose_session") && (
        <Button size="lg" className="mt-8 h-14 w-full text-lg" onClick={() => run()} disabled={pending || !selected}>
          {pending ? <Loader2 className="size-5 animate-spin" /> : null}
          Confirmar presença{person && people.length > 1 ? ` de ${person.name.split(" ")[0]}` : ""}
        </Button>
      )}
      <p className="mt-4 text-center text-xs text-subtle">
        <Link href={`/a/${academySlug}`}>Abrir a academia</Link>
      </p>
    </div>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-6 flex items-start gap-2 rounded-2xl border border-warning/30 bg-warning/10 p-4 text-sm">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" /> <span>{children}</span>
    </div>
  );
}
