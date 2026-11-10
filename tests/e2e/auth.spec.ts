import { expect, test } from "@playwright/test";
import { ADMIN, ALERT, login, logout, signup, STUDENT, TEACHER, uniqueEmail } from "./helpers";

test("registro: una cuenta nueva entra como alumno", async ({ page }) => {
  await signup(page, "Dana", uniqueEmail("registro"));
  await expect(page).toHaveURL(/\/es\/panel\/alumno$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Dana");
  await logout(page);
  await page.goto("/es/panel/alumno");
  await expect(page).toHaveURL(/\/es\/ingresar/);
});

test("registro: valida contraseña corta y correo repetido", async ({ page }) => {
  await signup(page, "Corta", uniqueEmail("corta"), "abc");
  await expect(page.locator(ALERT)).toContainText("al menos 8");

  await signup(page, "Repetido", STUDENT);
  await expect(page.locator(ALERT)).toContainText("Ya existe");
});

test("ingreso: contraseña incorrecta muestra un mensaje claro", async ({ page }) => {
  await login(page, STUDENT, "Equivocada1");
  await expect(page.locator(ALERT)).toContainText("no coinciden");
});

test("recuperar contraseña de punta a punta", async ({ page }) => {
  const email = uniqueEmail("recupero");
  await signup(page, "Recupero", email);
  await expect(page).toHaveURL(/panel\/alumno/);
  await logout(page);

  await page.goto("/es/recuperar");
  await page.locator("#email").fill(email);
  await page.getByRole("button", { name: "Enviar enlace" }).click();
  await page.getByRole("link", { name: /Modo de prueba/ }).click();

  await page.locator("#password").fill("ClaveNueva99");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.getByRole("status")).toContainText("Listo");

  await login(page, email, "ClaveNueva99");
  await expect(page).toHaveURL(/panel\/alumno/);
});

test("recuperar: un enlace inválido se explica", async ({ page }) => {
  await page.goto("/es/nueva-clave?oobCode=invalido");
  await page.locator("#password").fill("ClaveNueva99");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.locator(ALERT)).toContainText("ya no es válido");
});

test("sin sesión no se entra al panel y vuelve al destino", async ({ page }) => {
  await page.goto("/es/panel/perfil");
  await expect(page).toHaveURL(/\/es\/ingresar\?next=/);
  await page.locator("#email").fill(STUDENT);
  await page.locator("#password").fill("Prueba1234");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(/\/es\/panel\/perfil$/);
});

test("una cookie falsa no da acceso", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "session", value: "falsa", url: baseURL! }]);
  await page.goto("/es/panel/admin");
  await expect(page).toHaveURL(/\/es\/ingresar/);
});

test("permisos: el alumno no ve profesor ni admin", async ({ page }) => {
  await login(page, STUDENT);
  await expect(page).toHaveURL(/\/he\/panel\/alumno$/);
  for (const path of ["/es/panel/admin", "/es/panel/admin/usuarios", "/es/panel/admin/traducciones", "/es/panel/profesor"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/es\/panel\/alumno$/);
  }
});

test("permisos: el profesor no ve admin", async ({ page }) => {
  await login(page, TEACHER);
  await expect(page).toHaveURL(/\/es\/panel\/profesor$/);
  await page.goto("/es/panel/admin/usuarios");
  await expect(page).toHaveURL(/\/es\/panel\/profesor$/);
});

test("permisos: el administrador entra a su panel", async ({ page }) => {
  await login(page, ADMIN);
  await expect(page).toHaveURL(/\/es\/panel\/admin$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("administración");
});

test("perfil: cambia nombre e idioma", async ({ page }) => {
  await signup(page, "Sin Cambios", uniqueEmail("perfil"));
  await expect(page).toHaveURL(/panel\/alumno/);
  await page.goto("/es/panel/perfil");
  await page.locator("#displayName").fill("Nombre Nuevo");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByRole("status")).toContainText("Guardado");

  await page.locator("#locale").selectOption("he");
  await page.getByRole("button", { name: "Guardar" }).click();
  await expect(page).toHaveURL(/\/he\/panel\/perfil$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.goto("/he/panel/alumno");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Nombre Nuevo");
});
