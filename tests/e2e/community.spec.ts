import { expect, test, type Browser, type Page } from "@playwright/test";
import { ALERT, login, signup, TEACHER, uniqueEmail } from "./helpers";

async function newStudent(browser: Browser, opts: { baseURL?: string; viewport: { width: number; height: number } | null; isMobile: boolean }, name: string) {
  const context = await browser.newContext({ baseURL: opts.baseURL, viewport: opts.viewport, isMobile: opts.isMobile, hasTouch: !!opts.isMobile, reducedMotion: "reduce" });
  const page = await context.newPage();
  await signup(page, name, uniqueEmail(name.toLowerCase()));
  await expect(page).toHaveURL(/panel\/alumno/);
  return page;
}

async function join(page: Page, alias: string) {
  await page.goto("/es/panel/comunidad");
  await expect(page.getByRole("heading", { name: "Sumate a la plaza" })).toBeVisible();
  await page.getByLabel("Nombre que ven los demás").fill(alias);
  await page.getByLabel("Confirmo que tengo 18 años o más.").check();
  await page.getByLabel("Leí y acepto las reglas de la plaza.").check();
  await page.getByRole("button", { name: "Entrar a la plaza" }).click();
  await expect(page.getByTestId("composer")).toBeVisible();
}

async function publish(page: Page, text: string) {
  await page.getByLabel("¿Qué querés contar hoy en español?").fill(text);
  await page.getByRole("button", { name: "Publicar" }).click();
}

/** Palabra única para encontrar la publicación. Sin números: un número largo parece un teléfono y se rechaza. */
const tag = () => Date.now().toString(36).replace(/\d/g, (d) => "abcdefghij"[Number(d)]);

const confirmIn = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true }).click();

test("comunidad: sumarse, publicar, desafío, invitación aceptada, chat y bloqueo", async ({ page, browser, baseURL, viewport, isMobile }) => {
  test.setTimeout(180_000);
  const opts = { baseURL, viewport, isMobile };

  // Ana se suma: hace falta confirmar la mayoría de edad y las reglas.
  await signup(page, "Ana", uniqueEmail("ana"));
  await expect(page).toHaveURL(/panel\/alumno/);
  await page.getByTestId("community-card").getByRole("link", { name: "Ir a la plaza" }).click();
  await join(page, "Ana");

  // Los enlaces no se publican, y el texto no se pierde.
  await publish(page, "Miren www.ofertas.com");
  await expect(page.locator(ALERT)).toHaveText("No se pueden compartir enlaces.");
  await expect(page.getByLabel("¿Qué querés contar hoy en español?")).toHaveValue("Miren www.ofertas.com");

  const postText = `Hola, soy Ana y aprendo español ${tag()}`;
  await publish(page, postText);
  await expect(page.getByRole("status").filter({ hasText: "¡Publicado!" })).toBeVisible();
  await expect(page.getByTestId("post").filter({ hasText: postText })).toBeVisible();

  // Desafío de la semana: da puntos una sola vez.
  await page.getByTestId("current-challenge").getByRole("link", { name: "Responder el desafío" }).click();
  const answer = `Me llamo Ana, soy de Haifa y quiero viajar a Argentina ${tag()}`;
  await page.getByLabel("Tu respuesta en español").fill(answer);
  await page.getByRole("button", { name: "Enviar respuesta" }).click();
  await expect(page.getByText("Ya respondiste este desafío.")).toBeVisible();
  await expect(page.getByTestId("post").filter({ hasText: answer })).toBeVisible();

  // Beto se suma, aplaude y comenta.
  const beto = await newStudent(browser, opts, "Beto");
  await join(beto, "Beto");
  const anaPost = beto.getByTestId("post").filter({ hasText: postText });
  await anaPost.getByRole("button", { name: /Aplaudir/ }).click();
  await expect(anaPost.getByRole("button", { name: /Aplaudir · 1/ })).toHaveAttribute("aria-pressed", "true");
  await anaPost.getByRole("link", { name: "Comentarios (0)" }).click();
  await beto.getByLabel("Tu comentario en español").fill("¡Muy bien, Ana!");
  await beto.getByRole("button", { name: "Comentar" }).click();
  await expect(beto.getByTestId("comment").filter({ hasText: "¡Muy bien, Ana!" })).toBeVisible();

  // Para hablar en privado, Beto invita y Ana tiene que aceptar.
  await beto.getByTestId("post").getByRole("link", { name: /Ana/ }).first().click();
  await expect(beto.getByTestId("member-profile")).toContainText("Ana");
  await beto.getByLabel("Mensaje para Ana (opcional)").fill("¿Practicamos juntos?");
  await beto.getByRole("button", { name: "Invitar a practicar" }).click();
  await expect(beto.getByTestId("request-pending")).toBeVisible();

  await page.goto("/es/panel/comunidad/companeros");
  await expect(page.getByTestId("tab-count").first()).toHaveText("1");
  const invitation = page.getByTestId("incoming-request").filter({ hasText: "Beto" });
  await expect(invitation).toContainText("¿Practicamos juntos?");
  await invitation.getByRole("button", { name: "Aceptar" }).click();
  await expect(page.getByTestId("incoming-request")).toHaveCount(0);

  // Chat privado en las dos direcciones.
  await page.getByRole("link", { name: "Mensajes" }).click();
  await page.getByTestId("conversation").filter({ hasText: "Beto" }).click();
  await page.getByLabel("Escribí un mensaje").fill("¡Hola Beto! ¿Cómo estás?");
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByTestId("private-chat")).toContainText("¡Hola Beto! ¿Cómo estás?");

  await beto.goto("/es/panel/comunidad/mensajes");
  const conversation = beto.getByTestId("conversation").filter({ hasText: "Ana" });
  await expect(conversation).toContainText("1");
  await conversation.click();
  await expect(beto.getByTestId("private-chat")).toContainText("¡Hola Beto! ¿Cómo estás?");
  await beto.getByLabel("Escribí un mensaje").fill("Muy bien, gracias");
  await beto.getByRole("button", { name: "Enviar", exact: true }).click();
  // Ana lo recibe sin recargar (la pantalla pregunta cada 5 segundos).
  await expect(page.getByTestId("private-chat")).toContainText("Muy bien, gracias", { timeout: 20_000 });

  // Beto bloquea a Ana: se corta el contacto y deja de ver lo que publica.
  await beto.goto("/es/panel/comunidad/companeros");
  await beto.getByTestId("person").filter({ hasText: "Ana" }).first().click();
  await beto.getByRole("button", { name: "Bloquear" }).click();
  await confirmIn(beto, "Bloquear");
  await expect(beto.getByText("Bloqueaste a esta persona.")).toBeVisible();
  await beto.goto("/es/panel/comunidad");
  await expect(beto.getByTestId("post").filter({ hasText: postText })).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("No pueden escribirse en esta conversación.")).toBeVisible();
  await expect(page.getByLabel("Escribí un mensaje")).toHaveCount(0);

  // Beto se arrepiente y desbloquea desde su perfil social.
  await beto.getByRole("link", { name: "Mi perfil social" }).click();
  await beto.getByTestId("blocked-person").filter({ hasText: "Ana" }).getByRole("button", { name: "Desbloquear" }).click();
  await expect(beto.getByText("No bloqueaste a nadie.")).toBeVisible();
  await beto.context().close();
});

test("moderación: un reporte llega al profesor, que oculta la publicación y limita la cuenta", async ({ page, browser, baseURL, viewport, isMobile }) => {
  test.setTimeout(150_000);
  const opts = { baseURL, viewport, isMobile };

  await signup(page, "Spammer", uniqueEmail("spam"));
  await expect(page).toHaveURL(/panel\/alumno/);
  await join(page, "Vendedor");
  const spam = `Compren mis cursos baratos ${tag()}`;
  await publish(page, spam);
  await expect(page.getByTestId("post").filter({ hasText: spam })).toBeVisible();

  // Una alumna reporta la publicación y a la persona.
  const caro = await newStudent(browser, opts, "Caro");
  await join(caro, "Caro");
  const post = caro.getByTestId("post").filter({ hasText: spam });
  await post.getByRole("button", { name: "Reportar" }).click();
  await caro.getByRole("dialog").getByLabel("Es publicidad o spam").check();
  await caro.getByRole("dialog").getByRole("button", { name: "Enviar reporte" }).click();
  await expect(post.getByText("Gracias, lo vamos a revisar.")).toBeVisible();
  // No se puede reportar dos veces lo mismo.
  await post.getByRole("button", { name: "Reportar" }).click();
  await caro.getByRole("dialog").getByLabel("Es publicidad o spam").check();
  await caro.getByRole("dialog").getByRole("button", { name: "Enviar reporte" }).click();
  await expect(caro.getByRole("dialog").getByRole("alert")).toHaveText("Ya lo reportaste. Lo estamos revisando.");
  await caro.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();

  await post.getByRole("link", { name: /Vendedor/ }).click();
  await caro.getByRole("button", { name: "Reportar a esta persona" }).click();
  await caro.getByRole("dialog").getByLabel("Es publicidad o spam").check();
  await caro.getByRole("dialog").getByLabel("Detalle (opcional)").fill("Vende cursos");
  await caro.getByRole("dialog").getByRole("button", { name: "Enviar reporte" }).click();
  await expect(caro.getByText("Gracias, lo vamos a revisar.")).toBeVisible();

  // El profesor revisa.
  const teacherContext = await browser.newContext({ ...opts, hasTouch: !!opts.isMobile, reducedMotion: "reduce" });
  const teacher = await teacherContext.newPage();
  await login(teacher, TEACHER);
  await expect(teacher).toHaveURL(/panel\/profesor/);
  await teacher.goto("/es/panel/moderacion");
  const postGroup = teacher.getByTestId("report-group").filter({ hasText: spam });
  await expect(postGroup).toContainText("Es publicidad o spam · 1");
  await postGroup.getByRole("button", { name: "Ocultar" }).click();
  await confirmIn(teacher, "Ocultar");
  await expect(postGroup).toHaveCount(0);

  const userGroup = teacher.getByTestId("report-group").filter({ hasText: "Vende cursos" });
  await expect(userGroup).toContainText("Persona");
  await userGroup.getByRole("button", { name: "Limitar 7 días" }).click();
  await confirmIn(teacher, "Confirmar");
  await expect(teacher.getByTestId("muted-member").filter({ hasText: "Vendedor" })).toBeVisible();

  // La publicación ya no se ve y la cuenta queda limitada: puede leer pero no publicar.
  await caro.goto("/es/panel/comunidad");
  await expect(caro.getByTestId("post").filter({ hasText: spam })).toHaveCount(0);
  await page.goto("/es/panel/comunidad");
  await expect(page.getByTestId("muted-notice")).toBeVisible();
  await expect(page.getByTestId("composer")).toHaveCount(0);

  // El profesor levanta el límite.
  await teacher.getByTestId("muted-member").filter({ hasText: "Vendedor" }).getByRole("button", { name: "Quitar límite" }).click();
  await expect(teacher.getByTestId("muted-member").filter({ hasText: "Vendedor" })).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("composer")).toBeVisible();

  await teacherContext.close();
  await caro.context().close();
});

test("sin sumarse no se ve nada de la comunidad", async ({ page }) => {
  await signup(page, "Paseante", uniqueEmail("paseo"));
  await expect(page).toHaveURL(/panel\/alumno/);
  await page.goto("/es/panel/comunidad");
  await expect(page.getByRole("heading", { name: "Sumate a la plaza" })).toBeVisible();
  await expect(page.getByTestId("composer")).toHaveCount(0);
  await page.goto("/es/panel/comunidad/companeros");
  await expect(page.getByRole("heading", { name: "Sumate a la plaza" })).toBeVisible();
  await expect(page.getByTestId("person")).toHaveCount(0);
});
