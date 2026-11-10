import { expect, test, type Page } from "@playwright/test";
import { login, signup, TEACHER, uniqueEmail } from "./helpers";

async function say(page: Page, text: string) {
  const input = page.getByLabel("Escribí en español...");
  await input.fill(text);
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByTestId("chat")).toContainText(text);
}

async function createCharacter(page: Page) {
  await page.goto("/es/panel/juego");
  await expect(page.getByRole("heading", { name: "Creá tu personaje" })).toBeVisible();
  await page.getByRole("button", { name: "Rulos" }).click();
  await page.getByRole("button", { name: "Empezar mi vida en la ciudad" }).click();
  await expect(page.getByTestId("hud")).toContainText("0 puntos");
}

test("juego: crear personaje, misión del día 1 con corrección y apertura del supermercado", async ({ page, browser, baseURL, viewport, isMobile }) => {
  test.setTimeout(120_000);
  const email = uniqueEmail("jugador");
  await signup(page, "Jugadora", email);
  await expect(page).toHaveURL(/panel\/alumno/);
  await createCharacter(page);
  await expect(page.getByTestId("current-mission")).toContainText("Día 1");

  // El personaje arranca frente a su edificio.
  const door = page.getByTestId("door-panel");
  await expect(door).toContainText("Tu edificio");
  await door.getByRole("button", { name: "Entrar y hablar con Rosa" }).click();
  await page.getByRole("button", { name: "Empezar" }).click();
  await expect(page.getByTestId("chat")).toContainText("¿Cómo te llamás?");

  await say(page, "Me llamo Jugadora");
  await expect(page.getByTestId("chat")).toContainText("¡Mucho gusto, Jugadora!");
  await say(page, "Yo ser de Israel");
  await expect(page.getByTestId("tip")).toContainText("«soy»");
  await say(page, "Muchas gracias");

  await expect(page.getByText("¡Misión cumplida!")).toBeVisible();
  await expect(page.getByTestId("mission-xp")).toContainText("+50");
  await expect(page.getByText("Nuevo lugar abierto: Supermercado")).toBeVisible();
  await page.getByRole("button", { name: "Volver a la ciudad" }).click();
  await expect(page.getByTestId("current-mission")).toContainText("Día 2");
  await expect(page.getByTestId("hud")).toContainText("50 puntos");

  // El progreso queda guardado.
  await page.reload();
  await expect(page.getByTestId("hud")).toContainText("50 puntos");
  await expect(page.getByTestId("hud")).toContainText("Insignias: 1");

  // El profesor ve el juego y el error de gramática.
  const teacherContext = await browser.newContext({ baseURL, viewport, isMobile });
  const teacher = await teacherContext.newPage();
  await login(teacher, TEACHER);
  await teacher.getByTestId(`student-${email}`).click();
  const section = teacher.getByTestId("teacher-game");
  await expect(section).toContainText("Nivel 1 · 50 puntos");
  await expect(section).toContainText("Gramática");
  await expect(section).toContainText("«Yo ser de Israel»");
  await teacherContext.close();
});

test("juego: caminar con el teclado hasta el supermercado y hacer la compra", async ({ page, isMobile }) => {
  test.skip(isMobile, "El teclado se prueba en computadora; en celular se camina tocando el mapa.");
  test.setTimeout(120_000);
  await signup(page, "Compradora", uniqueEmail("compra"));
  await expect(page).toHaveURL(/panel\/alumno/);
  await createCharacter(page);

  // Día 1 rápido.
  await page.getByTestId("door-panel").getByRole("button").click();
  await page.getByRole("button", { name: "Empezar" }).click();
  await say(page, "Me llamo Sara");
  await say(page, "Soy de Haifa");
  await say(page, "Gracias");
  await page.getByRole("button", { name: "Volver a la ciudad" }).click();

  // Caminar hacia la derecha por la vereda hasta la puerta del supermercado.
  await page.getByTestId("city-canvas").hover();
  await page.keyboard.down("ArrowRight");
  await expect(page.getByTestId("door-panel")).toContainText("Supermercado", { timeout: 10_000 });
  await page.keyboard.up("ArrowRight");
  await page.getByTestId("door-panel").getByRole("button", { name: "Entrar y hablar con Marta" }).click();
  await page.getByRole("button", { name: "Empezar" }).click();

  await say(page, "Quiero una pizza");
  await expect(page.getByTestId("chat")).toContainText("no tenemos pizza");
  await say(page, "Quiero agua y pan, por favor");
  await expect(page.getByTestId("chat")).toContainText("Entonces querés agua y pan");
  await say(page, "No, nada más, gracias");
  await expect(page.getByTestId("chat")).toContainText("Son 2.100 pesos");
  await say(page, "Con tarjeta");
  await say(page, "Chau, gracias");
  await expect(page.getByText("Nueva insignia: Primera compra")).toBeVisible();
});

test("juego: la ayuda muestra un ejemplo en el idioma de la interfaz", async ({ page }) => {
  await signup(page, "Ayudada", uniqueEmail("ayuda"));
  await expect(page).toHaveURL(/panel\/alumno/);
  await createCharacter(page);
  await page.getByTestId("door-panel").getByRole("button").click();
  await page.getByRole("button", { name: "Empezar" }).click();
  await page.getByRole("button", { name: "Ayuda" }).click();
  await expect(page.getByTestId("hint")).toContainText("Me llamo Dana.");
});
