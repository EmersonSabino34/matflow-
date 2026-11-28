import { expect, test, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";

/**
 * The owner's first day on MATFLOW, through the real UI:
 * sign up → create academy → class with schedule → student → enrolment →
 * special session + roll call → graduation → community post → event →
 * settings → team invite → connect a TV to MATFLOW Arena.
 */
const run = randomUUID().slice(0, 6);
const email = `e2e-owner-${run}@test.matflow.local`;
const password = `Senha-${randomUUID()}`;
const academyName = `Academia E2E ${run}`;
let slug = "";

async function submit(page: Page, name: string | RegExp) {
  await page.getByRole("button", { name }).click();
}

test.describe.serial("owner journey", () => {
  test("sign up and create the academy", async ({ page }) => {
    await page.goto("/signup");
    await page.getByLabel("Nome completo").fill("Dona E2E");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill(password);
    await page.getByText("Aceito os termos").click();
    await submit(page, "Criar conta");
    await expect(page).toHaveURL(/\/onboarding/);

    const nameInput = page.getByLabel("Nome da academia");
    // Re-type until the client component is hydrated and suggests the slug.
    await expect(async () => {
      await nameInput.fill("");
      await nameInput.pressSequentially(academyName);
      await expect(page.getByLabel("Endereço no MATFLOW")).toHaveValue(`academia-e2e-${run}`, { timeout: 1000 });
    }).toPass({ timeout: 30_000 });
    slug = `academia-e2e-${run}`;
    await submit(page, /Criar academia/);
    await expect(page).toHaveURL(new RegExp(`/a/${slug}/setup`));
    await expect(page.getByRole("heading", { name: "Primeiros passos" })).toBeVisible();
  });

  test.beforeEach(async ({ page }, info) => {
    if (info.title.startsWith("sign up")) return;
    await page.goto("/login");
    await page.getByLabel("E-mail").fill(email);
    await page.getByLabel("Senha").fill(password);
    await submit(page, "Entrar");
    await expect(page).toHaveURL(new RegExp(`/a/${slug}`));
  });

  test("create a class with a weekly schedule", async ({ page }) => {
    await page.goto(`/a/${slug}/classes`);
    await page.getByLabel("Nome da turma *").fill("Fundamentos E2E");
    await page.getByText("Mais opções").click();
    await page.getByLabel("Capacidade máxima").fill("20");
    await submit(page, "Criar turma");
    await expect(page.getByRole("heading", { name: "Fundamentos E2E" })).toBeVisible();
    await expect(page.getByText("19:00 – 20:30")).toBeVisible();
  });

  test("register a student with consents and enrol them", async ({ page }) => {
    await page.goto(`/a/${slug}/students/new`);
    await page.getByLabel("Nome completo *").fill("Atleta E2E");
    await page.getByLabel("Data de nascimento").fill("1995-06-15");
    await page.getByLabel("E-mail").first().fill(`atleta-${run}@test.matflow.local`);
    await page.getByLabel("Faixa / nível").selectOption({ label: "Azul" });
    await page.getByText("Exibição no telão").click();
    await page.getByLabel("Assinado por").fill("Atleta E2E");
    await submit(page, "Cadastrar aluno");
    await expect(page.getByText("MATFLOW Passport")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Atleta E2E" })).toBeVisible();
    await expect(page.getByText("Autorizado por Atleta E2E").first()).toBeVisible();

    await page.goto(`/a/${slug}/classes`);
    await page.getByText("Fundamentos E2E").click();
    await page.getByLabel("Atleta E2E").check();
    await submit(page, /Matricular/);
    // The enrolled list updates and the picker reports nobody left to enrol.
    await expect(page.getByText("Todos os alunos ativos já estão nesta turma.")).toBeVisible();
    await expect(page.getByText("1 de 20 alunos matriculados")).toBeVisible();
  });

  test("run a special session roll call", async ({ page }) => {
    await page.goto(`/a/${slug}/schedule`);
    await page.getByLabel("Título (opcional)").fill("Open mat E2E");
    // Validation error must keep what the user typed (no React form reset).
    await page.getByLabel("Início").fill("11:00");
    await page.getByLabel("Término").fill("10:00");
    await submit(page, "Criar aula");
    await expect(page.getByText("O término deve ser depois do início.")).toBeVisible();
    await expect(page.getByLabel("Título (opcional)")).toHaveValue("Open mat E2E");
    await page.getByLabel("Término").fill("12:30");
    await submit(page, "Criar aula");
    await expect(page.getByRole("heading", { name: "Open mat E2E" })).toBeVisible();
    // One click marks everyone enrolled as present…
    await page.getByRole("button", { name: "Marcar todos presentes" }).click();
    await page.getByRole("button", { name: "Marcar presentes", exact: true }).click();
    await expect(page.getByRole("button", { name: "Presente", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("Professor ·")).toBeVisible();
    // …and each student can still be corrected individually.
    await page.getByRole("button", { name: "Falta", exact: true }).first().click();
    await expect(page.getByRole("button", { name: "Falta", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Presente", exact: true }).first().click();
    await expect(page.getByRole("button", { name: "Presente", exact: true }).first()).toHaveAttribute("aria-pressed", "true");
  });

  test("record a graduation", async ({ page }) => {
    await page.goto(`/a/${slug}/graduation`);
    await page.getByLabel("Aluno").selectOption({ label: "Atleta E2E" });
    await submit(page, "Confirmar graduação");
    await expect(page.getByText("Graduação registrada no passaporte")).toBeVisible();
    // Suggested next step was the 1st degree on the current blue belt.
    await expect(page.getByText("· Azul 1º grau")).toBeVisible();
  });

  test("publish on the community wall", async ({ page }) => {
    await page.goto(`/a/${slug}/community`);
    await page.getByPlaceholder(/Compartilhe/).fill("Primeiro treino no MATFLOW! Oss");
    await submit(page, "Publicar");
    await expect(page.getByText("Primeiro treino no MATFLOW! Oss")).toBeVisible();
    await page.getByRole("button", { name: /Oss/ }).first().click();
    await expect(page.getByRole("button", { name: /Oss · 1/ })).toBeVisible();
  });

  test("create an event and register the student", async ({ page }) => {
    await page.goto(`/a/${slug}/events`);
    await page.getByLabel("Título").fill("Seminário E2E");
    const d = new Date(Date.now() + 5 * 86400_000);
    await page.getByLabel("Início").fill(`${d.toISOString().slice(0, 10)}T10:00`);
    await page.getByLabel("Vagas").fill("1");
    await submit(page, "Criar evento");
    await expect(page.getByRole("heading", { name: "Seminário E2E" })).toBeVisible();
    await submit(page, "Inscrever aluno");
    await expect(page.getByRole("cell", { name: "Atleta E2E" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Confirmado" })).toBeVisible();
    await expect(page.getByText("de 1 vagas preenchidas")).toBeVisible();
  });

  test("update academy identity and invite an instructor", async ({ page }) => {
    await page.goto(`/a/${slug}/settings`);
    await page.getByLabel("Mensagem da academia").fill("Disciplina, respeito e evolução.");
    await submit(page, "Salvar identidade");
    await expect(page.getByText("Identidade atualizada.")).toBeVisible();

    await page.goto(`/a/${slug}/team`);
    await page.getByLabel("E-mail").fill(`prof-${run}@test.matflow.local`);
    await submit(page, "Gerar convite");
    await expect(page.getByText(/\/invite\//)).toBeVisible();
  });

  test("connect a TV to MATFLOW Arena", async ({ page, context }) => {
    const tv = await context.browser()!.newPage();
    await tv.goto("/arena");
    const codeEl = tv.locator("p.font-mono");
    await expect(codeEl).toHaveText(/^[A-Z2-9]{6}$/);
    const code = (await codeEl.textContent())!.trim();

    await page.goto(`/a/${slug}/arena`);
    await page.getByLabel("Código exibido na TV").fill(code);
    await page.getByLabel("Nome do telão").fill("TV E2E");
    await submit(page, "Conectar");
    await expect(page.getByText("Telão conectado!")).toBeVisible();

    // The TV picks up the pairing and starts the playlist (welcome slide first).
    await expect(tv.getByText("Bem-vindos")).toBeVisible({ timeout: 20_000 });
    await expect(tv.getByText("Disciplina, respeito e evolução.")).toBeVisible();
    await tv.close();
  });
});
