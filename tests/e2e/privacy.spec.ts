import { expect, test } from "@playwright/test";
import { ALERT, login, signup, uniqueEmail } from "./helpers";

test("privacidad: descargar mis datos y borrar la cuenta", async ({ page }) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("borrame");
  await signup(page, "Persona Temporal", email);
  await expect(page).toHaveURL(/panel\/alumno/);

  // Sin verificar el correo, el perfil lo avisa (la verificación se guarda en la carpeta de prueba).
  await page.goto("/es/panel/perfil");
  await expect(page.getByTestId("verify-email")).toBeVisible();

  // Descarga: un archivo con sus propios datos.
  const response = await page.request.get("/api/mis-datos");
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-disposition"]).toContain("mis-datos.json");
  const data = await response.json();
  expect(data.profile.email).toBe(email);
  expect(data.profile.termsVersion).toBeTruthy();

  // Borrado: pide escribir la palabra exacta.
  const account = page.getByTestId("account-section");
  await account.getByRole("button", { name: "Borrar mi cuenta" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/Para confirmar/).fill("no");
  await dialog.getByRole("button", { name: "Borrar para siempre" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("La palabra no coincide.");
  await dialog.getByLabel(/Para confirmar/).fill("BORRAR");
  await dialog.getByRole("button", { name: "Borrar para siempre" }).click();
  await expect(page.getByTestId("account-deleted")).toBeVisible();

  // La cuenta ya no existe.
  await login(page, email);
  await expect(page.locator(ALERT)).toBeVisible();
  await expect(page).toHaveURL(/ingresar/);
});

test("registro: hay que aceptar los términos, que se pueden leer", async ({ page }) => {
  await page.goto("/es/registro");
  await page.locator("#name").fill("Sin Aceptar");
  await page.locator("#email").fill(uniqueEmail("sinaceptar"));
  await page.locator("#password").fill("Prueba1234");
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
  // El navegador no deja enviar sin la casilla marcada.
  await expect(page).toHaveURL(/registro/);
  expect(await page.locator('input[name="terms"]').evaluate((el: HTMLInputElement) => el.validity.valueMissing)).toBe(true);

  for (const [path, title] of [["/es/terminos", "Términos y condiciones"], ["/es/privacidad", "Política de privacidad"], ["/he/creditos", "קרדיטים"]]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  }
  await expect(page.getByText("CC BY-SA 4.0")).toBeVisible();
});

test("seguridad: cabeceras, mapa del sitio y reglas para buscadores", async ({ request }) => {
  const home = await request.get("/es");
  const headers = home.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["permissions-policy"]).toContain("microphone=(self)");
  expect(headers["x-powered-by"]).toBeUndefined();

  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /es/panel");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/he/privacidad");
  expect((await request.get("/manifest.webmanifest")).ok()).toBe(true);

  // Un error del navegador se registra; un pedido de otro sitio, no.
  expect((await request.post("/api/errores", { data: { message: "prueba" }, headers: { origin: "https://otro.sitio" } })).status()).toBe(403);
});
