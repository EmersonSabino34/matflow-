import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/dal";
import { createClient } from "@/lib/supabase/server";
import { getAcademyReference } from "@/lib/domain/academy-data";
import { todayIn } from "@/lib/format";
import { PageHeader } from "@/components/ui/primitives";
import { ConfirmAction } from "@/components/ui/dialog";
import { Input } from "@/components/ui/form";
import { StudentForm } from "../../student-form";
import { deleteStudent, updateStudent } from "../../actions";

export const metadata: Metadata = { title: "Editar aluno" };

export default async function EditStudentPage({ params }: PageProps<"/a/[slug]/students/[studentId]/edit">) {
  const { slug, studentId } = await params;
  const ctx = await requireStaff(slug);
  const supabase = await createClient();
  const [{ data: student }, ref] = await Promise.all([
    supabase.from("students").select("*").eq("id", studentId).eq("academy_id", ctx.academy.id).maybeSingle(),
    getAcademyReference(supabase, ctx.academy.id),
  ]);
  if (!student) notFound();

  return (
    <div className="mx-auto max-w-3xl animate-rise">
      <PageHeader eyebrow="Alunos" title={`Editar ${student.full_name}`} />
      <StudentForm
        mode="edit"
        action={updateStudent.bind(null, slug, studentId)}
        values={student}
        units={ref.units}
        modalities={ref.modalities}
        ranks={ref.ranks}
        today={todayIn(ctx.academy.timezone)}
      />
      {ctx.isManager && (
        <div className="mt-10 rounded-2xl border border-danger/30 p-5">
          <h2 className="font-semibold text-danger">Excluir aluno</h2>
          <p className="mt-1 text-sm text-muted">
            Remove definitivamente o cadastro, presenças, graduações, autorizações e fotos (direito ao apagamento — RGPD/LGPD).
            Para apenas desligar o aluno, altere a situação para “Inativo”.
          </p>
          <div className="mt-4">
            <ConfirmAction
              action={deleteStudent.bind(null, slug)}
              fields={{ student_id: studentId }}
              trigger="Excluir definitivamente"
              triggerVariant="danger"
              title="Excluir aluno definitivamente?"
              description="Esta ação não pode ser desfeita."
              confirmLabel="Excluir"
            >
              <label className="block text-sm">
                Digite <strong>{student.full_name}</strong> para confirmar:
                <Input name="confirm_name" className="mt-2" autoComplete="off" required />
              </label>
            </ConfirmAction>
          </div>
        </div>
      )}
    </div>
  );
}
