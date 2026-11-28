import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AlertTriangle, Mail, Pencil, Phone, Trash2, UserRoundCheck } from "lucide-react";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { loadPassport } from "@/lib/domain/passport";
import { profileNames } from "@/lib/domain/academy-data";
import { formatDateTime } from "@/lib/format";
import { emailConfigured } from "@/lib/integrations/email";
import { AttendanceHistory, GraduationTimeline, PassportHeader } from "@/components/passport";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui/primitives";
import { ButtonLink } from "@/components/ui/button";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { ActionForm } from "@/components/action-form";
import { ConsentManager } from "@/components/consent-manager";
import { ConfirmAction } from "@/components/ui/dialog";
import { addGuardian, addNote, inviteForStudent, recordConsent, removeGuardian } from "../actions";

export const metadata: Metadata = { title: "Aluno" };

export default async function StudentPage({ params, searchParams }: PageProps<"/a/[slug]/students/[studentId]">) {
  const { slug, studentId } = await params;
  const { warn } = await searchParams;
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const data = await loadPassport(supabase, studentId);
  if (!data || data.student.academy_id !== ctx.academy.id) notFound();

  const [{ data: notes }, { data: pendingInvites }] = await Promise.all([
    supabase.from("student_notes").select("id, body, created_at, author_user_id").eq("student_id", studentId).order("created_at", { ascending: false }).limit(30),
    supabase.from("invitations").select("id, email, roles, expires_at").eq("student_id", studentId).is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()),
  ]);
  const authors = await profileNames(supabase, (notes ?? []).map((n) => n.author_user_id));
  const academy = ctx.academy;
  const s = data.student;
  const current = Object.fromEntries(data.latestConsent);

  return (
    <div className="space-y-6 animate-rise">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href={`/a/${slug}/students`} className="text-sm text-muted hover:text-fg">← Alunos</Link>
        <div className="flex gap-2">
          <ButtonLink href={`/a/${slug}/students/${studentId}/edit`} variant="secondary" size="sm">
            <Pencil className="size-4" /> Editar
          </ButtonLink>
        </div>
      </div>

      {typeof warn === "string" && (
        <Card className="flex items-center gap-2 border-warning/30 p-3 text-sm">
          <AlertTriangle className="size-4 text-warning" /> Aluno cadastrado, mas não foi possível salvar: {warn}. Tente novamente pela edição.
        </Card>
      )}

      <PassportHeader data={data} academy={academy} />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <GraduationTimeline data={data} locale={academy.locale} />
          <AttendanceHistory data={data} academy={academy} />
          <Card>
            <CardHeader title="Autorizações (RGPD/LGPD)" description="Histórico completo preservado. Sem autorização = não exibido." />
            <ConsentManager action={recordConsent.bind(null, slug, studentId)} current={current} locale={academy.locale} staffMode />
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Contato" />
            <CardBody className="space-y-2 text-sm">
              {s.email && <p className="flex items-center gap-2"><Mail className="size-4 text-subtle" /> {s.email}</p>}
              {s.phone && <p className="flex items-center gap-2"><Phone className="size-4 text-subtle" /> {s.phone}</p>}
              {s.emergency_contact_name && (
                <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs">
                  <strong>Emergência:</strong> {s.emergency_contact_name} {s.emergency_contact_phone && `· ${s.emergency_contact_phone}`}
                </p>
              )}
              {!s.email && !s.phone && !s.emergency_contact_name && <p className="text-muted">Nenhum contato registrado.</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Acesso ao portal" description="Aluno adulto acessa o próprio passaporte; responsáveis acompanham os filhos." />
            <CardBody className="space-y-4">
              {s.user_id ? (
                <p className="flex items-center gap-2 text-sm text-success"><UserRoundCheck className="size-4" /> Conta do aluno conectada.</p>
              ) : (
                <p className="text-sm text-muted">Sem conta conectada.</p>
              )}
              {(pendingInvites ?? []).map((i) => (
                <p key={i.id} className="text-xs text-muted">Convite pendente para {i.email} ({i.roles.includes("guardian") ? "responsável" : "aluno"})</p>
              ))}
              <ActionForm action={inviteForStudent.bind(null, slug, studentId)} submitLabel="Gerar convite" submitSize="sm">
                <>
                  <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                    <Field label="E-mail" name="email">
                      <Input id="invite-email" name="email" type="email" required defaultValue={s.user_id ? "" : (s.email ?? "")} />
                    </Field>
                    <Field label="Como" name="role">
                      <Select id="invite-role" name="role" defaultValue={s.user_id ? "guardian" : "student"}>
                        {!s.user_id && <option value="student">Aluno</option>}
                        <option value="guardian">Responsável</option>
                      </Select>
                    </Field>
                  </div>
                </>
              </ActionForm>
              {!emailConfigured() && <p className="text-xs text-subtle">Envio de e-mail não configurado: copie o link gerado e envie por mensagem.</p>}
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Responsáveis" />
            <ul className="divide-y divide-line">
              {data.guardians.map((g) => (
                <li key={g.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{g.name} {g.relationship && <span className="font-normal text-muted">· {g.relationship}</span>}</div>
                    <div className="truncate text-xs text-muted">{[g.email, g.phone].filter(Boolean).join(" · ") || "Sem contato"}</div>
                  </div>
                  {g.guardian_user_id && <Badge tone="success">Portal</Badge>}
                  <ConfirmAction
                    action={removeGuardian.bind(null, slug)}
                    fields={{ guardian_id: g.id }}
                    trigger={<Trash2 className="size-3.5" />}
                    triggerVariant="ghost"
                    title={`Remover ${g.name}?`}
                    description="O responsável perde o acesso ao perfil deste aluno."
                    confirmLabel="Remover"
                  />
                </li>
              ))}
            </ul>
            <CardBody className="border-t border-line">
              <ActionForm action={addGuardian.bind(null, slug, studentId)} submitLabel="Adicionar responsável" submitSize="sm" submitVariant="secondary">
                <>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Field label="Nome" name="name"><Input id="g-name" name="name" required /></Field>
                    <Field label="Parentesco" name="relationship"><Input id="g-rel" name="relationship" /></Field>
                    <Field label="E-mail" name="email"><Input id="g-email" name="email" type="email" /></Field>
                    <Field label="Telefone" name="phone"><Input id="g-phone" name="phone" type="tel" /></Field>
                  </div>
                </>
              </ActionForm>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Observações da equipe" description="Visíveis apenas para professores e gestores." />
            <CardBody className="space-y-4">
              <ActionForm action={addNote.bind(null, slug, studentId)} submitLabel="Salvar observação" submitSize="sm" submitVariant="secondary">
                <Textarea name="body" required maxLength={4000} placeholder="Evolução técnica, cuidados, combinados…" />
              </ActionForm>
              <ul className="space-y-3">
                {(notes ?? []).map((n) => (
                  <li key={n.id} className="rounded-xl bg-surface-2 px-3 py-2.5 text-sm">
                    <p className="whitespace-pre-line">{n.body}</p>
                    <p className="mt-1 text-xs text-subtle">{authors.get(n.author_user_id ?? "")?.name ?? "Equipe"} · {formatDateTime(n.created_at, academy)}</p>
                  </li>
                ))}
              </ul>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
