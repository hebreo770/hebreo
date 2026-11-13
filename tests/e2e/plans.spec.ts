import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { ADMIN, login, signup, uniqueEmail } from "./helpers";
import { completeQuiz } from "./quiz-helpers";

type Opts = { baseURL?: string; viewport: { width: number; height: number } | null; isMobile: boolean };

/** El administrador trabaja en la computadora (el alumno es el que se prueba en celular). */
async function adminPage(browser: Browser, opts: Opts) {
  const context = await browser.newContext({ baseURL: opts.baseURL, viewport: { width: 1280, height: 800 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  await login(page, ADMIN);
  await expect(page).toHaveURL(/panel\/admin/);
  return page;
}

async function newStudent(page: Page, name: string) {
  const email = uniqueEmail(name.toLowerCase().replace(/\s/g, ""));
  await signup(page, name, email);
  await expect(page).toHaveURL(/panel\/alumno/);
  return email;
}

/** Correos que quedaron en la carpeta de prueba para una persona. */
function outboxFor(email: string): string[] {
  const dir = join(process.cwd(), ".media", "outbox");
  try {
    return readdirSync(dir)
      .map((name) => readFileSync(join(dir, name), "utf8"))
      .filter((content) => content.includes(`Para: ${email}`));
  } catch {
    return [];
  }
}

test("planes: WhatsApp para pedirlos, código generado por el administrador y canje del alumno", async ({ page, browser, baseURL, viewport, isMobile }) => {
  test.setTimeout(180_000);
  const opts = { baseURL, viewport, isMobile };
  const admin = await adminPage(browser, opts);

  // Número de WhatsApp de la academia.
  await admin.goto("/es/panel/admin/planes");
  const whatsapp = admin.getByTestId("whatsapp-form");
  await whatsapp.getByLabel("Número con código de país").fill("+972 50 123 4567");
  await whatsapp.getByRole("button", { name: "Guardar" }).click();
  await expect(whatsapp.getByRole("status")).toHaveText("Guardado");

  // Un plan sin precio no se puede publicar.
  const club = admin.getByTestId("plan-admin-club");
  await club.locator("summary").click();
  await club.getByLabel("Estado").selectOption("published");
  await club.getByRole("button", { name: "Guardar" }).click();
  await expect(club.getByRole("alert")).toHaveText("Poné un precio antes de publicar el plan.");

  // Precio y publicación del plan Academia.
  const academy = admin.getByTestId("plan-admin-academia");
  await academy.locator("summary").click();
  await academy.getByLabel("Precio", { exact: true }).fill("25");
  await academy.getByLabel("Estado").selectOption("published");
  await academy.getByRole("button", { name: "Guardar" }).click();
  await expect(academy.getByRole("status")).toHaveText("Guardado");

  // La página pública muestra los planes publicados y el botón de WhatsApp.
  await page.goto("/es#planes");
  await expect(page.getByTestId("plan-academia")).toContainText("25");
  await expect(page.getByTestId("plan-gratis")).toContainText("Gratis");
  await expect(page.getByTestId("plan-club")).toHaveCount(0);
  const ask = page.getByTestId("plan-academia").getByRole("link", { name: "Consultar por WhatsApp" });
  await expect(ask).toHaveAttribute("href", /^https:\/\/wa\.me\/972501234567\?text=.*Academia/);

  // El alumno ve el botón con su pedido ya escrito (plan, precio y su correo).
  const email = await newStudent(page, "Compradora");
  await expect(page.getByTestId("plan-name")).toHaveText("Gratis");
  await page.goto("/es/panel/plan");
  await expect(page.getByTestId("current-plan")).toContainText("Gratis");
  const want = page.getByTestId("plan-academia").getByRole("link", { name: "Quiero este plan" });
  await expect(want).toHaveAttribute("href", new RegExp(`^https://wa\\.me/972501234567\\?text=.*Academia.*${encodeURIComponent(email).replace(/[.]/g, "\\.")}`));

  // Después del pago, el administrador genera dos códigos.
  const generate = admin.getByTestId("generate-codes");
  await generate.getByLabel("Plan").selectOption({ label: "Academia" });
  await expect(generate.getByLabel("Días")).toHaveValue("30");
  await generate.getByLabel("Cantidad").fill("2");
  await generate.getByLabel("Nota (opcional)").fill("Compradora, transferencia");
  await generate.getByRole("button", { name: "Generar código" }).click();
  const fresh = admin.getByTestId("new-code");
  await expect(fresh).toHaveCount(2);
  const [code, spare] = await fresh.allTextContents();
  await expect(admin.getByTestId("new-codes").getByRole("link", { name: "Mandar por WhatsApp" }).first()).toHaveAttribute("href", new RegExp(code));

  // El alumno lo canjea (aunque lo escriba en minúsculas y con espacios).
  const redeem = page.getByTestId("redeem-code");
  await redeem.getByLabel("Código").fill(` ${code.toLowerCase().replace(/-/g, " ")} `);
  await redeem.getByRole("button", { name: "Canjear" }).click();
  await expect(page.getByTestId("redeem-code").getByRole("status")).toHaveText("¡Listo! Tu plan ya está activo.");
  await expect(page.getByTestId("current-plan")).toContainText("Academia");
  await expect(page.getByTestId("current-plan")).toContainText("Vigente hasta");
  await expect(page.getByTestId("plan-academia")).toContainText("Es tu plan");

  // El mismo código no sirve dos veces.
  await page.getByTestId("redeem-code").getByLabel("Código").fill(code);
  await page.getByTestId("redeem-code").getByRole("button", { name: "Canjear" }).click();
  await expect(page.getByTestId("redeem-code").getByRole("alert")).toHaveText("Ese código no es válido o ya se usó. Revisalo y probá de nuevo.");

  // El administrador ve quién lo usó y anula el que sobró.
  await admin.goto("/es/panel/admin/planes");
  await expect(admin.getByTestId("plan-code").filter({ hasText: code })).toContainText("Usado");
  await expect(admin.getByTestId("plan-code").filter({ hasText: code })).toContainText(email);
  const spareRow = admin.getByTestId("plan-code").filter({ hasText: spare });
  await expect(spareRow).toContainText("Disponible");
  await spareRow.getByRole("button", { name: "Anular" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Anular" }).click();
  await expect(admin.getByTestId("plan-code").filter({ hasText: spare })).toContainText("Anulado");
  await expect(admin.getByTestId("subscription").filter({ hasText: email })).toContainText("Por código");
  await page.getByTestId("redeem-code").getByLabel("Código").fill(spare);
  await page.getByTestId("redeem-code").getByRole("button", { name: "Canjear" }).click();
  await expect(page.getByTestId("redeem-code").getByRole("alert")).toContainText("no es válido");

  // Avisos: al administrador le llega el canje; al alumno, en el sitio y por correo (carpeta de prueba).
  await expect(async () => {
    await admin.goto("/es/panel/avisos");
    await expect(admin.getByTestId("notification").filter({ hasText: "Compradora activó el plan Academia con un código" }).first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await page.goto("/es/panel/avisos");
  await expect(page.getByTestId("notification").filter({ hasText: "Tu plan está activo" })).toBeVisible();
  await expect.poll(() => outboxFor(email).some((mail) => mail.includes("Tu plan está activo"))).toBe(true);

  // Preferencias: apaga los correos del plan.
  const prefs = page.getByTestId("notify-prefs");
  await prefs.getByLabel("Mi plan · Por correo").uncheck();
  await prefs.getByRole("button", { name: "Guardar" }).click();
  await expect(prefs.getByRole("status")).toHaveText("Guardado");
  await page.reload();
  await expect(page.getByTestId("notify-prefs").getByLabel("Mi plan · Por correo")).not.toBeChecked();

  // Baja del plan: vuelve al gratuito.
  await admin.goto("/es/panel/admin/planes");
  const sub = admin.getByTestId("subscription").filter({ hasText: email });
  await sub.getByRole("button", { name: "Dar de baja" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Confirmar" }).click();
  await expect(admin.getByTestId("subscription").filter({ hasText: email })).toHaveCount(0);
  await page.goto("/es/panel/plan");
  await expect(page.getByTestId("current-plan")).toContainText("Gratis");

  // Las estadísticas cuentan alumnos y planes.
  await admin.goto("/es/panel/admin/estadisticas");
  await expect(admin.getByTestId("stats")).toContainText("Alumnos");
  await expect(admin.getByTestId("stats")).toContainText("Con plan pago");
  await admin.context().close();
});

test("certificado: al terminar el curso con un plan que lo incluye, se emite y se puede verificar", async ({ page, browser, baseURL, viewport, isMobile }) => {
  test.setTimeout(300_000);
  const opts = { baseURL, viewport, isMobile };
  const email = await newStudent(page, "Graduada Feliz");
  const admin = await adminPage(browser, opts);
  await admin.goto("/es/panel/admin/planes");
  const assign = admin.getByTestId("assign-plan");
  await assign.getByLabel("Correo del alumno").fill(email);
  await assign.getByLabel("Plan").selectOption({ label: "Academia" });
  await assign.getByRole("button", { name: "Asignar" }).click();
  await expect(assign.getByRole("status")).toHaveText("Plan asignado.");

  for (const lesson of ["a1-s1-l1", "a1-s1-l2", "a1-s1-l3", "a1-s2-l1"]) {
    await page.goto(`/es/panel/leccion/${lesson}`);
    await page.getByRole("link", { name: /Hacer la evaluación|Volver a intentar/ }).click();
    await completeQuiz(page, { lessonId: lesson });
    await expect(page.getByText("¡Aprobaste!")).toBeVisible();
  }

  // Al terminar llega el aviso; el certificado se emite cuando confirma su nombre completo.
  // El aviso se crea justo después de responder: se recarga hasta que aparece.
  await expect(async () => {
    await page.goto("/es/panel/avisos");
    await expect(page.getByTestId("notification").filter({ hasText: "Ya podés emitir tu certificado" })).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 30_000 });
  await page.goto("/es/panel/curso/a1-primeros-pasos");
  const block = page.getByTestId("course-certificate");
  await expect(block).toContainText("¡Terminaste el curso!");
  await block.getByLabel("Tu nombre completo").fill("Graduada Feliz Cohen");
  await block.getByRole("button", { name: "Obtener mi certificado" }).click();
  await block.getByRole("link", { name: "Ver mi certificado" }).click();
  await expect(page).toHaveURL(/\/es\/certificado\/[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{2}$/);
  await expect(page.getByTestId("certificate-name")).toHaveText("Graduada Feliz Cohen");
  await expect(page.getByTestId("certificate")).toContainText("Nivel A1");
  await expect(page.getByTestId("certificate")).toContainText("No es un título oficial");
  const url = page.url();

  // Cualquiera puede verificarlo, sin cuenta.
  const visitor = await browser.newContext({ ...opts, hasTouch: !!opts.isMobile, reducedMotion: "reduce" });
  const anon = await visitor.newPage();
  await anon.goto(url.replace("/es/", "/he/"));
  await expect(anon.getByTestId("certificate-status")).toContainText("תעודה בתוקף");
  await anon.goto(url.replace(/[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{2}$/, "AAAA-BBBB-CC"));
  await expect(anon.getByRole("heading", { name: /no está en el mapa/ })).toBeVisible();

  // El administrador lo anula y la verificación lo muestra.
  await admin.goto("/es/panel/admin/estadisticas");
  const row = admin.getByTestId("certificate-row").filter({ hasText: "Graduada Feliz" }).first();
  await row.getByRole("button", { name: "Anular" }).click();
  await admin.getByRole("dialog").getByRole("button", { name: "Anular" }).click();
  await expect(row).toContainText("Certificado anulado");
  await anon.goto(url);
  await expect(anon.getByTestId("certificate-status")).toContainText("Certificado anulado");

  await visitor.close();
  await admin.context().close();
});

test("tareas diarias: se pueden ejecutar en el simulador y responden un resumen", async ({ request }) => {
  const response = await request.get("/api/cron/diario");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({ callReminders: expect.any(Number), expiring: expect.any(Number), practice: expect.any(Number) });
});

test("avisos de pagos: sin servicio conectado, el aviso del proveedor se rechaza", async ({ request }) => {
  const response = await request.post("/api/pagos/aviso", { data: { type: "paid", uid: "alguien", planId: "academia" } });
  expect(response.status()).toBe(501);
});
