import { expect, test, type Browser, type Locator, type Page } from "@playwright/test";
import { ADMIN, ALERT, login, signup, uniqueEmail } from "./helpers";

async function asAdmin(browser: Browser, baseURL: string, isMobile: boolean, viewport: { width: number; height: number } | null) {
  const context = await browser.newContext({ baseURL, isMobile, viewport, hasTouch: !!isMobile, reducedMotion: "reduce" });
  const page = await context.newPage();
  await login(page, ADMIN);
  await expect(page).toHaveURL(/panel\/admin$/);
  return page;
}

function saveButton(page: Page, field: Locator) {
  return page.locator("form", { has: field }).getByRole("button", { name: "Guardar" });
}

function confirmDialog(page: Page) {
  return page.locator("dialog[open]").getByRole("button", { name: "Confirmar" });
}

test("admin: busca, cambia el rol y el cambio aplica en el acto", async ({ page, browser, baseURL, isMobile, viewport }) => {
  const email = uniqueEmail("rol");
  await signup(page, "Futuro Profe", email);
  await expect(page).toHaveURL(/panel\/alumno/);

  const admin = await asAdmin(browser, baseURL!, isMobile, viewport);
  await admin.goto(`/es/panel/admin/usuarios?q=${encodeURIComponent(email)}`);
  const row = admin.getByTestId(`user-${email}`);
  await row.getByLabel("Rol").selectOption("teacher");
  await row.getByRole("button", { name: "Cambiar rol" }).click();
  await confirmDialog(admin).click();
  await expect(row.getByText("Profesor", { exact: true }).first()).toBeVisible();

  await page.goto("/es/panel");
  await expect(page).toHaveURL(/panel\/profesor$/);
});

test("admin: cancelar la confirmación no cambia nada", async ({ page, browser, baseURL, isMobile, viewport }) => {
  const email = uniqueEmail("cancela");
  await signup(page, "Cancela", email);
  await expect(page).toHaveURL(/panel\/alumno/);

  const admin = await asAdmin(browser, baseURL!, isMobile, viewport);
  await admin.goto(`/es/panel/admin/usuarios?q=${encodeURIComponent(email)}`);
  const row = admin.getByTestId(`user-${email}`);
  await row.getByRole("button", { name: "Suspender" }).click();
  await admin.locator("dialog[open]").getByRole("button", { name: "Cancelar" }).click();
  await admin.reload();
  await expect(row.locator(".badge", { hasText: "Suspendida" })).toHaveCount(0);
});

test("admin: suspender corta la sesión abierta y reactivar devuelve el acceso", async ({ page, browser, baseURL, isMobile, viewport }) => {
  const email = uniqueEmail("suspendida");
  await signup(page, "Persona Bloqueada", email);
  await expect(page).toHaveURL(/panel\/alumno/);

  const admin = await asAdmin(browser, baseURL!, isMobile, viewport);
  await admin.goto(`/es/panel/admin/usuarios?q=${encodeURIComponent(email)}`);
  const row = admin.getByTestId(`user-${email}`);
  await row.getByRole("button", { name: "Suspender" }).click();
  await confirmDialog(admin).click();
  await expect(row.locator(".badge", { hasText: "Suspendida" })).toBeVisible();

  await page.goto("/es/panel/alumno");
  await expect(page).toHaveURL(/\/es\/ingresar/);
  await login(page, email);
  await expect(page.locator(ALERT)).toContainText("suspendida");

  await row.getByRole("button", { name: "Reactivar" }).click();
  await confirmDialog(admin).click();
  await expect(row.getByRole("button", { name: "Suspender" })).toBeVisible();

  await login(page, email);
  await expect(page).toHaveURL(/panel\/alumno/);
});

test("admin: no puede modificarse a sí mismo", async ({ browser, baseURL, isMobile, viewport }) => {
  const admin = await asAdmin(browser, baseURL!, isMobile, viewport);
  await admin.goto(`/es/panel/admin/usuarios?q=${encodeURIComponent(ADMIN)}`);
  const row = admin.getByTestId(`user-${ADMIN}`);
  await expect(row.getByText("Vos")).toBeVisible();
  await expect(row.getByRole("button", { name: "Suspender" })).toHaveCount(0);
});

test("traducciones: editar, ver el cambio, validar y restaurar", async ({ browser, baseURL, isMobile, viewport }) => {
  const admin = await asAdmin(browser, baseURL!, isMobile, viewport);
  await admin.goto("/es/panel/admin/traducciones");
  await admin.locator("#translation-search").fill("cta.title");

  const field = admin.getByLabel("cta.title Español");
  const nuevo = `Título de prueba ${isMobile ? "móvil" : "pc"}`;
  await field.fill(nuevo);
  await saveButton(admin, field).click();
  await expect(admin.getByText("Modificado", { exact: true })).toBeVisible();

  await admin.goto("/es");
  await expect(admin.getByRole("heading", { level: 2, name: nuevo })).toBeVisible();

  await admin.goto("/es/panel/admin/traducciones");
  await admin.locator("#translation-search").fill("cta.title");
  await admin.getByRole("button", { name: "Restaurar original" }).click();
  await confirmDialog(admin).click();
  await expect(admin.getByText("Modificado", { exact: true })).toHaveCount(0);

  // Un marcador borrado rompería el texto: el sistema lo impide.
  await admin.locator("#translation-search").fill("student.greeting");
  const greeting = admin.getByLabel("student.greeting Español");
  await greeting.fill("Hola, alumno");
  await saveButton(admin, greeting).click();
  await expect(admin.locator(ALERT)).toContainText("marcadores");
});
