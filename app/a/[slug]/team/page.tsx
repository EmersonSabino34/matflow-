import type { Metadata } from "next";
import { SectionTabs } from "@/components/app-shell/section-tabs";
import { sectionTabs } from "@/lib/nav";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { ROLE_LABELS } from "@/lib/domain/invitations";
import { emailConfigured } from "@/lib/integrations/email";
import { formatDate } from "@/lib/format";
import { Avatar, Badge, Card, CardBody, CardHeader, PageHeader } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { ConfirmAction } from "@/components/ui/dialog";
import { Checkbox, Field, Input, Select } from "@/components/ui/form";
import type { Role } from "@/lib/auth/dal";
import { inviteTeamMember, revokeInvitation, updateMemberRoles } from "./actions";

export const metadata: Metadata = { title: "Equipe" };

const ALL_ROLES: Role[] = ["owner", "admin", "instructor", "student", "guardian"];
const ROLE_HINT: Record<Role, string> = {
  owner: "Controle total, incluindo assinatura",
  admin: "Gestão completa, exceto proprietários",
  instructor: "Turmas, chamada, graduações e eventos",
  student: "Passaporte, agenda, comunidade",
  guardian: "Acompanha os filhos",
};

export default async function TeamPage({ params }: PageProps<"/a/[slug]/team">) {
  const { slug } = await params;
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase.rpc("team_members", { p_academy: ctx.academy.id }),
    supabase.from("invitations").select("id, email, roles, expires_at, created_at, student:students(full_name)").eq("academy_id", ctx.academy.id).is("accepted_at", null).is("revoked_at", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }),
  ]);
  const loc = { locale: ctx.academy.locale, timezone: ctx.academy.timezone };
  const inviteRoles: Role[] = ctx.isManager ? (ctx.isOwner ? ALL_ROLES : ALL_ROLES.filter((r) => r !== "owner")) : ["student", "guardian"];
  const staff = (members ?? []).filter((m) => m.roles.some((r) => r === "owner" || r === "admin" || r === "instructor"));
  const community = (members ?? []).filter((m) => !staff.includes(m));

  const MemberRow = ({ m }: { m: NonNullable<typeof members>[number] }) => (
    <li className="px-5 py-3">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center gap-3">
          <Avatar name={m.display_name || m.full_name || "?"} size={36} />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-medium">{m.display_name || m.full_name || "Sem nome"}{m.user_id === ctx.user.id && <span className="text-muted"> (você)</span>}</div>
            <div className="truncate text-xs text-muted">{m.email ?? ""}</div>
          </div>
          <div className="hidden flex-wrap justify-end gap-1 sm:flex">
            {m.roles.map((r) => <Badge key={r} tone={r === "owner" ? "gold" : r === "admin" || r === "instructor" ? "primary" : "neutral"}>{ROLE_LABELS[r]}</Badge>)}
            {m.status === "disabled" && <Badge tone="danger">Desativado</Badge>}
          </div>
        </summary>
        {ctx.isManager && (
          <div className="mt-3 rounded-xl border border-line p-4">
            <ActionForm action={updateMemberRoles.bind(null, slug)} hidden={{ membership_id: m.membership_id }} submitLabel="Salvar" submitSize="sm" resetOnSuccess={false}>
              <div className="grid gap-2 sm:grid-cols-2">
                {ALL_ROLES.filter((r) => ctx.isOwner || r !== "owner" || m.roles.includes("owner")).map((r) => (
                  <Checkbox key={r} name="roles" value={r} defaultChecked={m.roles.includes(r)} label={ROLE_LABELS[r]} hint={ROLE_HINT[r]} disabled={r === "owner" && !ctx.isOwner} />
                ))}
              </div>
              <Field label="Acesso" name="status">
                <Select name="status" defaultValue={m.status} className="w-48">
                  <option value="active">Ativo</option>
                  <option value="disabled">Desativado</option>
                </Select>
              </Field>
            </ActionForm>
          </div>
        )}
      </details>
    </li>
  );

  return (
    <div className="animate-rise">
      <SectionTabs tabs={sectionTabs(ctx, "settings")} active={`/a/${slug}/team`} />
      <PageHeader title="Equipe e convites" description="Uma pessoa pode ter vários papéis — por exemplo, professor e aluno." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="space-y-6">
          <Card>
            <CardHeader title="Equipe" description={`${staff.length} pessoas`} />
            <ul className="divide-y divide-line">{staff.map((m) => <MemberRow key={m.membership_id} m={m} />)}</ul>
          </Card>
          <Card>
            <CardHeader title="Alunos e responsáveis com acesso" description={`${community.length} contas`} />
            {community.length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">Convide alunos e responsáveis pela página de cada aluno, para ligar a conta ao perfil certo.</p>
            ) : (
              <ul className="divide-y divide-line">{community.map((m) => <MemberRow key={m.membership_id} m={m} />)}</ul>
            )}
          </Card>
        </div>
        <div className="space-y-6">
          <Card>
            <CardHeader title="Convidar" description="O convite vale por 14 dias e só pode ser aceito pelo e-mail convidado." />
            <CardBody>
              <ActionForm action={inviteTeamMember.bind(null, slug)} submitLabel="Gerar convite">
                <>
                  <>
                    <Field label="E-mail" name="email"><Input id="email" name="email" type="email" required /></Field>
                    <div className="space-y-2">
                      {inviteRoles.map((r) => <Checkbox key={r} name="roles" value={r} label={ROLE_LABELS[r]} hint={ROLE_HINT[r]} defaultChecked={r === "instructor" && ctx.isManager} />)}
                    </div>
                  </>
                </>
              </ActionForm>
              {!emailConfigured() && <p className="mt-3 text-xs text-subtle">Envio de e-mail não configurado (RESEND_API_KEY). O link do convite é exibido para você copiar.</p>}
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Convites pendentes" />
            {(invites ?? []).length === 0 ? (
              <p className="px-5 py-4 text-sm text-muted">Nenhum convite pendente.</p>
            ) : (
              <ul className="divide-y divide-line">
                {invites!.map((i) => (
                  <li key={i.id} className="flex items-center gap-3 px-5 py-3 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium">{i.email}</div>
                      <div className="text-xs text-muted">{i.roles.map((r) => ROLE_LABELS[r]).join(", ")}{i.student?.full_name && ` · ${i.student.full_name}`} · expira {formatDate(i.expires_at, loc)}</div>
                    </div>
                    {ctx.isManager && (
                      <ConfirmAction action={revokeInvitation.bind(null, slug)} fields={{ invitation_id: i.id }} trigger="Revogar" triggerVariant="ghost" title="Revogar este convite?" confirmLabel="Revogar" />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}
