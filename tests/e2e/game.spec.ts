import { expect, test, type Page } from "@playwright/test";
import { ADMIN, login, signup, TEACHER, uniqueEmail } from "./helpers";
import { completeQuiz } from "./quiz-helpers";

async function say(page: Page, text: string) {
  const input = page.getByLabel("Escribí en español...");
  await input.fill(text);
  await page.getByRole("button", { name: "Enviar" }).click();
  await expect(page.getByTestId("chat")).toContainText(text);
}

async function createCharacter(page: Page) {
  await page.goto("/es/panel/juego");
  await expect(page.getByRole("heading", { name: "Creá tu personaje" })).toBeVisible();
  await page.getByRole("button", { name: "Personaje 3" }).click();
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
  const teacherContext = await browser.newContext({ baseURL, viewport, isMobile, hasTouch: !!isMobile, reducedMotion: "reduce" });
  const teacher = await teacherContext.newPage();
  await login(teacher, TEACHER);
  await teacher.getByTestId(`student-${email}`).click();
  const section = teacher.getByTestId("teacher-game");
  await expect(section).toContainText("Nivel 1 · 50 puntos");
  await expect(section).toContainText("Gramática");
  await expect(section).toContainText("«Yo ser de Israel»");
  await teacherContext.close();
});

test("juego: caminar hasta el supermercado (teclado en computadora, joystick en celular) y hacer la compra", async ({ page, isMobile }) => {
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
  if (isMobile) {
    // En el celular se camina con el joystick: se apoya el dedo y se arrastra hacia la derecha.
    const stick = page.getByTestId("joystick");
    const box = (await stick.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2, { steps: 4 });
    await expect(page.getByTestId("door-panel")).toContainText("Supermercado", { timeout: 10_000 });
    await page.mouse.up();
  } else {
    await page.getByTestId("city-canvas").hover();
    await page.keyboard.down("ArrowRight");
    await expect(page.getByTestId("door-panel")).toContainText("Supermercado", { timeout: 10_000 });
    await page.keyboard.up("ArrowRight");
  }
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

test("juego: la lista de lugares lleva caminando y la flecha atrás cierra la conversación", async ({ page }) => {
  test.setTimeout(90_000);
  await signup(page, "Paseante", uniqueEmail("paseo"));
  await expect(page).toHaveURL(/panel\/alumno/);
  await createCharacter(page);

  // Los lugares cerrados no se pueden elegir; el edificio propio sí.
  await page.getByRole("button", { name: "Lugares" }).click();
  const list = page.getByRole("dialog", { name: "Lugares de la ciudad" });
  await expect(list.getByRole("button", { name: /Hospital/ })).toBeDisabled();
  await list.getByRole("button", { name: /Tu edificio/ }).click();
  await expect(page.getByTestId("door-panel")).toContainText("Tu edificio");

  // Entrar a la misión y volver con la flecha "atrás" del navegador.
  await page.getByTestId("door-panel").getByRole("button").click();
  await expect(page.getByRole("button", { name: "Empezar" })).toBeVisible();
  await page.goBack();
  await expect(page.getByTestId("door-panel")).toContainText("Tu edificio");
  await expect(page).toHaveURL(/panel\/juego/);

  // El botón de volver lleva al panel.
  await page.getByRole("link", { name: "Salir de la ciudad" }).click();
  await expect(page).toHaveURL(/panel\/alumno/);
});

test("juego: una lección con «En la ciudad» arma sola su misión, que se juega después de aprobarla", async ({ page, browser, baseURL, viewport, isMobile }) => {
  test.setTimeout(180_000);

  // El administrador completa «En la ciudad» en la primera lección del curso A1.
  const adminContext = await browser.newContext({ baseURL, viewport, isMobile, hasTouch: !!isMobile, reducedMotion: "reduce" });
  const admin = await adminContext.newPage();
  await login(admin, ADMIN);
  await expect(admin).toHaveURL(/panel\/admin/);
  await admin.goto("/es/panel/admin/lecciones/a1-s1-l1");
  const form = admin.getByTestId("city-form");
  await form.getByLabel("Crear una misión en la ciudad con esta lección").check();
  await form.getByLabel("Lugar de la ciudad").selectOption({ label: "Café" });
  await form.getByLabel("Nombre del personaje").fill("Lucas");
  await form.locator("#npcRole_es").fill("Mozo del café");
  await form.locator("#intro_es").fill("Después de clase entrás al café a practicar.");
  await form.locator("#step1_npc").fill("¡Hola! ¿Qué te sirvo?");
  await form.locator("#step1_goal_es").fill("Pedí un café");
  await form.locator("#step1_answer").fill("Quiero un café, por favor");
  await form.locator("#step2_npc").fill("¿Algo más?");
  await form.locator("#step2_goal_es").fill("Respondé si querés algo más");
  await form.locator("#step2_answer").fill("No, gracias");
  await form.locator("#step2_keywords").fill("no, nada");
  await form.locator("#outro_es").fill("¡Que lo disfrutes! Volvé cuando quieras.");
  await form.getByRole("button", { name: "Guardar misión de la ciudad" }).click();
  await expect(form.getByRole("status")).toHaveText("Guardado");
  await admin.reload();
  await expect(admin.getByTestId("city-form")).toContainText("Lista: esta lección ya tiene su misión en la ciudad.");
  await adminContext.close();

  // Un alumno juega los días 1 y 2 de la historia.
  await signup(page, "Practicante", uniqueEmail("practica"));
  await expect(page).toHaveURL(/panel\/alumno/);
  await createCharacter(page);
  await page.getByTestId("door-panel").getByRole("button").click();
  await page.getByRole("button", { name: "Empezar" }).click();
  await say(page, "Me llamo Noa");
  await say(page, "Soy de Haifa");
  await say(page, "Gracias");
  await page.getByRole("button", { name: "Volver a la ciudad" }).click();
  await page.getByTestId("current-mission").click();
  await expect(page.getByTestId("door-panel")).toContainText("Supermercado", { timeout: 15_000 });
  await page.getByTestId("door-panel").getByRole("button").click();
  await page.getByRole("button", { name: "Empezar" }).click();
  await say(page, "Quiero agua y pan, por favor");
  await say(page, "No, nada más, gracias");
  await say(page, "Con tarjeta");
  await say(page, "Chau, gracias");
  await page.getByRole("button", { name: "Volver a la ciudad" }).click();

  // La misión de la lección aparece como la que sigue, pero primero hay que estudiar.
  const card = page.getByTestId("current-mission");
  await expect(card).toContainText("Día 3");
  await expect(card).toContainText("Primero estudiá la lección");
  await card.click();
  await expect(page).toHaveURL(/panel\/leccion\/a1-s1-l1/);
  await page.getByRole("link", { name: /Hacer la evaluación|Volver a intentar/ }).click();
  await completeQuiz(page, { lessonId: "a1-s1-l1" });
  await expect(page.getByText("¡Aprobaste!")).toBeVisible();

  // Ahora sí: en la ciudad, el café está abierto y Lucas espera.
  await page.goto("/es/panel/juego");
  await expect(page.getByTestId("current-mission")).toContainText("Te espera Lucas");
  await page.getByTestId("current-mission").click();
  await expect(page.getByTestId("door-panel")).toContainText("Café", { timeout: 15_000 });
  await page.getByTestId("door-panel").getByRole("button", { name: "Entrar y hablar con Lucas" }).click();
  await expect(page.getByText("Después de clase entrás al café a practicar.")).toBeVisible();
  await page.getByRole("button", { name: "Empezar" }).click();
  await expect(page.getByTestId("chat")).toContainText("¿Qué te sirvo?");
  await say(page, "Hola");
  await expect(page.getByTestId("chat")).toContainText("Perdón, no te entendí");
  await say(page, "Un café con leche");
  await expect(page.getByTestId("chat")).toContainText("¿Algo más?");
  await say(page, "No, nada más");
  await expect(page.getByText("¡Misión cumplida!")).toBeVisible();
  await expect(page.getByTestId("mission-xp")).toContainText("+30");
});
