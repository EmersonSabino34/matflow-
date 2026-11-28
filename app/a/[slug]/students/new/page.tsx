import type { Metadata } from "next";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getAcademyReference } from "@/lib/domain/academy-data";
import { todayIn } from "@/lib/format";
import { PageHeader } from "@/components/ui/primitives";
import { StudentForm } from "../student-form";
import { createStudent } from "../actions";

export const metadata: Metadata = { title: "Novo aluno" };

export default async function NewStudentPage({ params }: PageProps<"/a/[slug]/students/new">) {
  const { slug } = await params;
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const ref = await getAcademyReference(supabase, ctx.academy.id);
  return (
    <div className="mx-auto max-w-3xl animate-rise">
      <PageHeader eyebrow="Alunos" title="Novo aluno" description="Preencha o básico agora e complete o resto quando quiser." />
      <StudentForm
        mode="create"
        action={createStudent.bind(null, slug)}
        units={ref.units}
        modalities={ref.modalities}
        ranks={ref.ranks}
        today={todayIn(ctx.academy.timezone)}
      />
    </div>
  );
}
