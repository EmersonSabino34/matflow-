import Link from "next/link";
import type { Metadata } from "next";
import { getAcademyContext } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getMyStudents } from "@/lib/domain/academy-data";
import { loadPassport } from "@/lib/domain/passport";
import { AttendanceHistory, GraduationTimeline, PassportHeader } from "@/components/passport";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui/primitives";
import { ConsentManager } from "@/components/consent-manager";
import { buttonClass } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { recordConsent } from "../students/actions";

export const metadata: Metadata = { title: "Passaporte" };

export default async function MyPassportPage({ params, searchParams }: PageProps<"/a/[slug]/me">) {
  const { slug } = await params;
  const { student: requested } = await searchParams;
  const ctx = await getAcademyContext(slug);
  const supabase = await createClient();
  const mine = await getMyStudents(supabase, ctx.user.id, ctx.academy.id);

  if (mine.length === 0) {
    return (
      <div className="animate-rise">
        <PageHeader title="MATFLOW Passport" />
        <Card>
          <EmptyState title="Nenhum perfil de aluno ligado à sua conta" description="Peça à academia um convite vinculado ao seu perfil de aluno ou ao perfil do seu filho." />
        </Card>
      </div>
    );
  }

  const selectedId = typeof requested === "string" && mine.some((m) => m.id === requested) ? requested : mine[0].id;
  const data = await loadPassport(supabase, selectedId);
  if (!data) return null;
  const isGuardianView = data.student.user_id !== ctx.user.id;

  return (
    <div className="space-y-6 animate-rise">
      {mine.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist" aria-label="Perfis">
          {mine.map((s) => (
            <Link key={s.id} role="tab" aria-selected={s.id === selectedId} href={`/a/${slug}/me?student=${s.id}`} className={cn(buttonClass(s.id === selectedId ? "primary" : "secondary", "sm"), "rounded-full")}>
              {s.display_name ?? s.full_name}
            </Link>
          ))}
        </div>
      )}
      <PassportHeader data={data} academy={ctx.academy} />
      <div className="grid gap-6 lg:grid-cols-2">
        <GraduationTimeline data={data} locale={ctx.academy.locale} />
        <AttendanceHistory data={data} academy={ctx.academy} />
      </div>
      <Card>
        <CardHeader
          title="Privacidade e autorizações"
          description={isGuardianView ? "Como responsável, você decide o que pode ser exibido sobre esta criança." : "Você decide o que pode ser exibido sobre você. Pode revogar a qualquer momento."}
        />
        <ConsentManager action={recordConsent.bind(null, slug, selectedId)} current={Object.fromEntries(data.latestConsent)} locale={ctx.academy.locale} staffMode={false} />
      </Card>
    </div>
  );
}
