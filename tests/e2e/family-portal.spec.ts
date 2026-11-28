import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

/**
 * Student side, through the real UI: portal home with in-app check-in,
 * consent management in the passport, and the QR check-in screen.
 * Setup uses the same RPCs/policies as the app (owner signs in via the API).
 */
const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
const admin = createClient(URL_, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const run = randomUUID().slice(0, 6);
const password = `Senha-${randomUUID()}`;

async function account(label: string, name: string) {
  const email = `${label}-${run}@test.matflow.local`;
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name: name } });
  if (error) throw error;
  const client = createClient(URL_, KEY, { auth: { persistSession: false } });
  await client.auth.signInWithPassword({ email, password });
  return { id: data.user.id, email, client };
}

test("student checks in from the app, manages consents and uses the QR screen", async ({ page }) => {
  const owner = await account("fam-owner", "Dono Portal");
  const student = await account("fam-student", "Aluna Portal");
  const slug = `portal-${run}`;
  const { data: academyId } = await owner.client.rpc("create_academy", { p_name: `Portal ${run}`, p_slug: slug, p_country: "BR", p_timezone: "America/Sao_Paulo", p_currency: "BRL", p_locale: "pt-BR" });
  await owner.client.from("academies").update({ settings: { app_checkin_enabled: true } }).eq("id", academyId);
  const { data: st } = await owner.client.from("students").insert({ academy_id: academyId, full_name: "Aluna Portal" }).select("id").single();
  const { data: cls } = await owner.client.from("classes").insert({ academy_id: academyId, name: "Treino da Manhã" }).select("id").single();
  await owner.client.from("class_enrollments").insert({ academy_id: academyId, class_id: cls!.id, student_id: st!.id });
  const now = Date.now();
  const { data: session } = await owner.client
    .from("class_sessions")
    .insert({ academy_id: academyId, class_id: cls!.id, starts_at: new Date(now - 5 * 60_000).toISOString(), ends_at: new Date(now + 55 * 60_000).toISOString(), is_special: true })
    .select("id")
    .single();
  const { data: invite } = await owner.client.rpc("create_invitation", { p_academy: academyId, p_email: student.email, p_roles: ["student"], p_student: st!.id });

  // The student opens the invite link signed in and accepts it through the UI.
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(student.email);
  await page.getByLabel("Senha").fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/app/);
  await page.goto(`/invite/${invite}`);
  await page.getByRole("button", { name: "Aceitar convite" }).click();
  await expect(page).toHaveURL(new RegExp(`/a/${slug}$`));

  // Portal home: in-app check-in for the open class.
  await expect(page.getByRole("heading", { name: `Portal ${run}` })).toBeVisible();
  await page.getByRole("button", { name: "Fazer check-in" }).click();
  await expect(page.getByText("Oss! Presença registrada.")).toBeVisible();

  // Passport: counts the real presence; consent can be granted in-app.
  await page.goto(`/a/${slug}/me`);
  await expect(page.getByText("MATFLOW Passport")).toBeVisible();
  const consentRow = page.locator("li", { hasText: "Exibição no telão" });
  await consentRow.getByRole("button", { name: "Autorizar" }).click();
  await expect(consentRow.getByText(/Autorizado por Aluna Portal/)).toBeVisible();
  await expect(consentRow.getByRole("button", { name: "Revogar" })).toBeVisible();

  // QR screen for the same class: already checked in.
  const { data: token } = await owner.client.rpc("issue_checkin_token", { p_kind: "s", p_ref: session!.id });
  await page.goto(`/c/${token}`);
  await page.getByRole("button", { name: /Confirmar presença/ }).click();
  await expect(page.getByText("Presença já registrada")).toBeVisible();

  // Staff-only areas stay hidden from the student.
  await page.goto(`/a/${slug}/students`);
  await expect(page.getByText("Página não encontrada")).toBeVisible();

  const { count } = await admin.from("attendances").select("id", { count: "exact", head: true }).eq("session_id", session!.id);
  expect(count).toBe(1);
});
