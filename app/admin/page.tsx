import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isPlatformAdmin } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, formatMoney, formatNumber } from "@/lib/format";
import { SUB_STATUS_LABEL } from "@/lib/billing/plans";
import { Badge, Card, CardHeader, PageHeader, Stat } from "@/components/ui/primitives";
import { ActionForm } from "@/components/action-form";
import { Input, Select } from "@/components/ui/form";
import { setAcademyStatus } from "./actions";

export const metadata: Metadata = { title: "Superadmin" };

interface Metrics {
  academies_total: number;
  academies_active: number;
  academies_suspended: number;
  subscriptions_trialing: number;
  subscriptions_active: number;
  subscriptions_past_due: number;
  mrr_cents: number;
  students_total: number;
  users_total: number;
  storage_bytes: number;
  checkins_30d: number;
}

export default async function AdminHome() {
  if (!(await isPlatformAdmin())) notFound();
  const supabase = await createClient();
  const [{ data: m }, { data: academies }, { data: logs }] = await Promise.all([
    supabase.rpc("admin_platform_metrics"),
    supabase.rpc("admin_academies"),
    supabase.from("audit_logs").select("id, action, entity, created_at, academy_id, metadata").order("created_at", { ascending: false }).limit(15),
  ]);
  const metrics = (m ?? {}) as unknown as Metrics;
  const loc = { locale: "pt-PT", timezone: "Europe/Lisbon" };

  return (
    <div className="space-y-6 animate-rise">
      <PageHeader title="Plataforma MATFLOW" description="Métricas agregadas. Dados pessoais das academias não são exibidos aqui." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Academias" value={metrics.academies_total ?? 0} hint={`${metrics.academies_active ?? 0} ativas · ${metrics.academies_suspended ?? 0} suspensas`} />
        <Stat label="Assinaturas ativas" value={metrics.subscriptions_active ?? 0} hint={`${metrics.subscriptions_trialing ?? 0} em teste · ${metrics.subscriptions_past_due ?? 0} pendentes`} />
        <Stat label="MRR (estimado)" value={formatMoney(metrics.mrr_cents ?? 0, "EUR", "pt-PT")} hint="Assinaturas ativas/pendentes, preços de catálogo" />
        <Stat label="Check-ins (30 dias)" value={formatNumber(metrics.checkins_30d ?? 0, "pt-PT")} hint={`${metrics.students_total ?? 0} alunos · ${metrics.users_total ?? 0} contas · ${((metrics.storage_bytes ?? 0) / 1024 / 1024).toFixed(1)} MB`} />
      </div>

      <Card className="overflow-hidden">
        <CardHeader title="Academias" />
        <div className="overflow-x-auto">
          <table className="mf-table">
            <thead><tr><th>Academia</th><th>Plano</th><th>Membros</th><th>Alunos</th><th>Última atividade</th><th>Status</th></tr></thead>
            <tbody>
              {(academies ?? []).map((a) => (
                <tr key={a.id}>
                  <td>
                    <div className="font-medium">{a.name}</div>
                    <div className="text-xs text-muted">/{a.slug} · {a.country} · criada {formatDateTime(a.created_at, loc)}</div>
                  </td>
                  <td>
                    <div>{a.plan_name ?? "—"}</div>
                    <div className="text-xs text-muted">{SUB_STATUS_LABEL[a.subscription_status ?? ""] ?? ""}</div>
                  </td>
                  <td className="tabular-nums">{a.members}</td>
                  <td className="tabular-nums">{a.students}</td>
                  <td className="text-muted">{a.last_activity ? formatDateTime(a.last_activity, loc) : "—"}</td>
                  <td>
                    <details>
                      <summary className="cursor-pointer list-none"><Badge tone={a.status === "active" ? "success" : "danger"}>{a.status === "active" ? "Ativa" : a.status === "suspended" ? "Suspensa" : "Cancelada"}</Badge></summary>
                      <ActionForm action={setAcademyStatus} hidden={{ academy_id: a.id }} submitLabel="Aplicar" submitSize="sm" className="mt-2 w-56">
                        <Select name="status" defaultValue={a.status === "active" ? "suspended" : "active"}>
                          <option value="active">Reativar</option>
                          <option value="suspended">Suspender</option>
                          <option value="cancelled">Cancelar</option>
                        </Select>
                        <Input name="reason" placeholder="Motivo (obrigatório)" required />
                      </ActionForm>
                    </details>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card>
        <CardHeader title="Auditoria recente" />
        <ul className="divide-y divide-line text-sm">
          {(logs ?? []).map((l) => (
            <li key={l.id} className="flex gap-3 px-5 py-2.5">
              <code className="text-xs text-primary">{l.action}</code>
              <span className="flex-1 truncate text-xs text-muted">{JSON.stringify(l.metadata)}</span>
              <span className="text-xs text-subtle">{formatDateTime(l.created_at, loc)}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
