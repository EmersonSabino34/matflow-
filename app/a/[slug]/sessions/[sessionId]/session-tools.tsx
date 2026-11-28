"use client";

import { useActionState, useState } from "react";
import { CalendarClock, QrCode } from "lucide-react";
import { idle, type ActionState } from "@/lib/actions";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/dialog";
import { Field, FormMessage, Input, StatefulForm, SubmitButton } from "@/components/ui/form";
import { RotatingQr } from "@/components/rotating-qr";

export function SessionQrButton({ fetchUrl, title }: { fetchUrl: () => Promise<{ url: string } | { error: string }>; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
        <QrCode className="size-4" /> QR de check-in
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={title} description="Os alunos escaneiam com a câmera do celular. O código muda a cada 30 segundos.">
        <div className="flex flex-col items-center gap-3">
          {open && <RotatingQr fetchUrl={fetchUrl} size={300} />}
          <p className="text-center text-xs text-muted">Válido apenas durante a janela de check-in da aula.</p>
        </div>
      </Modal>
    </>
  );
}

export function RescheduleButton({ action, defaults }: { action: (prev: ActionState, fd: FormData) => Promise<ActionState>; defaults: { date: string; start: string; end: string } }) {
  const [open, setOpen] = useState(false);
  const [state, formAction, pending] = useActionState(action, idle);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        <CalendarClock className="size-4" /> Reagendar
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title="Reagendar aula" description="A aula original é cancelada e uma nova é criada. Os alunos matriculados são notificados.">
        <StatefulForm formAction={formAction} state={state} pending={pending} className="space-y-4">
          <Field label="Nova data" name="date" state={state}>
            <Input id="date" name="date" type="date" defaultValue={defaults.date} required />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Início" name="start" state={state}>
              <Input id="start" name="start" type="time" defaultValue={defaults.start} required />
            </Field>
            <Field label="Término" name="end" state={state}>
              <Input id="end" name="end" type="time" defaultValue={defaults.end} required />
            </Field>
          </div>
          <FormMessage state={state} />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancelar</Button>
            <SubmitButton>Reagendar</SubmitButton>
          </div>
        </StatefulForm>
      </Modal>
    </>
  );
}
