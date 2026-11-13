import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, type Page } from "@playwright/test";
import type { Question } from "../../src/modules/academy/types";
import { ADMIN, ALERT, login, logout, signup, TEACHER, uniqueEmail } from "./helpers";
import { completeQuiz } from "./quiz-helpers";

const LESSON_1 = "/es/panel/leccion/a1-s1-l1";

async function newStudent(page: Page, name: string) {
  const email = uniqueEmail(name.toLowerCase().replace(/\s/g, ""));
  await signup(page, name, email);
  await expect(page).toHaveURL(/panel\/alumno/);
  return email;
}

async function takeQuiz(page: Page, lessonPath: string, options: Parameters<typeof completeQuiz>[1] = {}) {
  await page.goto(lessonPath);
  await page.getByRole("link", { name: /Hacer la evaluación|Volver a intentar/ }).click();
  await completeQuiz(page, { ...options, lessonId: lessonPath.split("/").pop() });
}

test.describe("academia", () => {
  test("alumno: completa la semana 1; la semana 2 se abre con el plan Academia", async ({ page, browser, baseURL, viewport, isMobile }) => {
    test.setTimeout(240_000);
    const email = await newStudent(page, "Recorrido");

    // El curso A1 es el primero; otras pruebas pueden crear cursos extra.
    await page.getByRole("link", { name: "Seguir" }).first().click();
    await expect(page).toHaveURL(new RegExp(`${LESSON_1}$`));
    await expect(page.getByText("todavía no está cargado")).toBeVisible();

    for (const lesson of ["a1-s1-l1", "a1-s1-l2", "a1-s1-l3"]) {
      await takeQuiz(page, `/es/panel/leccion/${lesson}`);
      await expect(page.getByText("¡Aprobaste!")).toBeVisible();
      await expect(page.getByTestId("quiz-score")).toContainText("6 de 6");
      await page.getByRole("link", { name: "Volver a la lección" }).click();
      await expect(page.getByText("Lección completada")).toBeVisible();
    }

    await page.goto("/es/panel/curso/a1-primeros-pasos");
    await expect(page.getByTestId("week-a1-s1")).toContainText("Semana completada");
    // El plan gratuito incluye solo la primera semana.
    await expect(page.getByTestId("week-a1-s2").getByTestId("week-plan-locked")).toContainText("incluida en los planes pagos");

    // El administrador le asigna el plan Academia (por ejemplo, después de una transferencia).
    const adminContext = await browser.newContext({ baseURL, viewport, isMobile, hasTouch: !!isMobile, reducedMotion: "reduce" });
    const admin = await adminContext.newPage();
    await login(admin, ADMIN);
    await expect(admin).toHaveURL(/panel\/admin/);
    await admin.goto("/es/panel/admin/planes");
    const assign = admin.getByTestId("assign-plan");
    await assign.getByLabel("Correo del alumno").fill(email);
    await assign.getByLabel("Plan").selectOption({ label: "Academia" });
    await assign.getByRole("button", { name: "Asignar" }).click();
    await expect(assign.getByRole("status")).toHaveText("Plan asignado.");
    await adminContext.close();

    await page.reload();
    await expect(page.getByTestId("week-a1-s2").getByRole("link", { name: /Pedir un café/ })).toBeVisible();
    await page.goto("/es/panel/avisos");
    await expect(page.getByTestId("notification").filter({ hasText: "Tu plan está activo" })).toContainText("Ya tenés el plan Academia");
  });

  test("alumno: no puede saltear lecciones ni abrir semanas bloqueadas", async ({ page }) => {
    await newStudent(page, "Curioso");
    await page.goto("/es/panel/leccion/a1-s1-l2");
    await expect(page.getByText("todavía está bloqueada")).toBeVisible();
    await page.goto("/es/panel/leccion/a1-s1-l2/evaluacion");
    await expect(page).toHaveURL(/a1-s1-l2$/);
    await page.goto("/es/panel/leccion/a1-s2-l1");
    await expect(page.getByText("todavía está bloqueada")).toBeVisible();
    await page.goto("/es/panel/curso/a1-primeros-pasos");
    await expect(page.getByTestId("week-a1-s2")).toContainText("incluida en los planes pagos");
  });

  test("error con explicación, informe del profesor y acciones de seguimiento", async ({ page, browser, baseURL, viewport, isMobile }) => {
    test.setTimeout(180_000);
    const email = await newStudent(page, "Con Errores");
    await takeQuiz(page, LESSON_1, { wrongFirst: true });
    await expect(page.getByTestId("quiz-score")).toContainText("5 de 6");
    await expect(page.getByText("¡Aprobaste!")).toBeVisible();

    const teacherContext = await browser.newContext({ baseURL, viewport, isMobile, hasTouch: !!isMobile, reducedMotion: "reduce" });
    const teacher = await teacherContext.newPage();
    await login(teacher, TEACHER);
    await teacher.getByTestId(`student-${email}`).click();
    await expect(teacher.getByRole("heading", { level: 1 })).toContainText("Con Errores");
    await expect(teacher.getByTestId("frequent-errors")).toContainText("1 veces");

    await teacher.getByPlaceholder("Escribí una observación").fill("Repasar el verbo ser.");
    await teacher.getByRole("button", { name: "Agregar observación" }).click();
    await expect(teacher.getByTestId("notes")).toContainText("Repasar el verbo ser.");

    // Abrir la semana 2 antes de tiempo.
    const week2 = teacher.getByTestId("report-week-a1-s2");
    await week2.getByRole("button", { name: "Abrir semana" }).click();
    await teacher.locator("dialog[open]").getByRole("button", { name: "Confirmar" }).click();
    await expect(week2.getByText("Abierta por el profesor")).toBeVisible();
    await page.goto("/es/panel/leccion/a1-s2-l1");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Pedir un café");

    // Pedir que repita la lección 1.
    const week1 = teacher.getByTestId("report-week-a1-s1");
    await week1.getByRole("button", { name: "Pedir que repita" }).click();
    await teacher.locator("dialog[open]").getByRole("button", { name: "Confirmar" }).click();
    await page.goto(LESSON_1);
    await expect(page.getByText("Intentos usados: 0 de 3")).toBeVisible();
    await teacherContext.close();
  });

  test("el alumno no ve el panel del profesor ni el informe de otros", async ({ page }) => {
    await newStudent(page, "Sin Permiso");
    await page.goto("/es/panel/profesor/alumno/cualquiera");
    await expect(page).toHaveURL(/panel\/alumno$/);
    await page.goto("/es/panel/admin/cursos");
    await expect(page).toHaveURL(/panel\/alumno$/);
  });

  test("los videos solo se sirven con firma vigente", async ({ request }) => {
    const future = Math.floor(Date.now() / 1000) + 600;
    const bad = await request.get(`/api/media/local/videos/x/video.webm?exp=${future}&sig=falsa`);
    expect(bad.status()).toBe(403);
    const expired = await request.get(`/api/media/local/videos/x/video.webm?exp=1&sig=falsa`);
    expect(expired.status()).toBe(403);
    const traversal = await request.get(`/api/media/local/..%2F.env.local?exp=${future}&sig=x`);
    expect([403, 404]).toContain(traversal.status());
  });
});

/** Genera un video WebM de 3 segundos dentro del navegador, sin archivos externos. */
async function makeTestVideo(page: Page): Promise<string> {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 320;
    canvas.height = 180;
    const ctx = canvas.getContext("2d")!;
    const recorder = new MediaRecorder(canvas.captureStream(15), { mimeType: "video/webm" });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    let frame = 0;
    const draw = setInterval(() => {
      ctx.fillStyle = `hsl(${frame * 12}, 70%, 45%)`;
      ctx.fillRect(0, 0, 320, 180);
      ctx.fillStyle = "#fff";
      ctx.font = "32px sans-serif";
      ctx.fillText(`PRUEBA ${frame}`, 20, 100);
      frame += 1;
    }, 66);
    recorder.start(250);
    await new Promise((resolve) => setTimeout(resolve, 3200));
    const stopped = new Promise((resolve) => (recorder.onstop = resolve));
    recorder.stop();
    await stopped;
    clearInterval(draw);
    const bytes = new Uint8Array(await new Blob(chunks, { type: "video/webm" }).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  });
  const path = join(tmpdir(), `prueba-${Date.now()}.webm`);
  writeFileSync(path, Buffer.from(base64, "base64"));
  return path;
}

test("administrador: arma un curso con video y el alumno lo completa", async ({ page, browser, baseURL, viewport, isMobile }) => {
  test.skip(isMobile, "El recorrido completo del editor se prueba en computadora.");
  test.setTimeout(240_000);
  const stamp = Date.now();
  const adminContext = await browser.newContext({ baseURL, viewport, isMobile, hasTouch: !!isMobile, reducedMotion: "reduce" });
  const admin = await adminContext.newPage();
  await login(admin, ADMIN);
  await expect(admin).toHaveURL(/panel\/admin$/);

  // 1. Subir un video desde el panel.
  await admin.goto("/es/panel/admin/videos");
  const file = await makeTestVideo(admin);
  const videoTitle = `Video de prueba ${stamp}`;
  const uploader = admin.getByTestId("video-uploader");
  await uploader.getByLabel("Nombre del video").fill(videoTitle);
  await uploader.locator('input[type="file"]').setInputFiles(file);
  await uploader.getByRole("button", { name: "Subir video" }).click();
  await expect(uploader.getByText("Video listo.")).toBeVisible({ timeout: 30_000 });
  await expect(admin.getByTestId(`video-${videoTitle}`)).toContainText("0:03");

  // 2. Crear un curso publicado.
  await admin.goto("/es/panel/admin/cursos");
  await admin.locator("#title_es").fill(`Curso de prueba ${stamp}`);
  await admin.locator("#title_he").fill(`קורס בדיקה ${stamp}`);
  await admin.locator("#status").selectOption("published");
  await admin.getByRole("button", { name: "Crear curso" }).click();
  await expect(admin).toHaveURL(/panel\/admin\/cursos\/[^/]+$/);
  const courseId = admin.url().split("/").pop()!;

  // 3. Semana publicada con una lección.
  const addWeek = admin.getByTestId("add-week");
  await addWeek.locator("#title_es").fill("Semana de prueba");
  await addWeek.locator("#title_he").fill("שבוע בדיקה");
  await addWeek.getByRole("button", { name: "Agregar semana" }).click();
  const week = admin.getByTestId("admin-week-1");
  await expect(week).toContainText("Semana de prueba");
  await week.getByText("Editar", { exact: true }).click();
  await week.locator("select[name=status]").selectOption("published");
  await week.getByRole("button", { name: "Guardar semana" }).click();
  await expect(week).toContainText("Publicado");

  const addLesson = week.locator("[data-testid^=add-lesson]");
  await addLesson.locator("#title_es").fill("Lección con video");
  await addLesson.locator("#title_he").fill("שיעור עם סרטון");
  await addLesson.getByRole("button", { name: "Agregar lección" }).click();
  await week.getByRole("link", { name: "Editar lección" }).click();

  // 4. Publicar la lección y crear una pregunta (el video se asigna después, desde Videos).
  await admin.locator("#status").selectOption("published");
  await admin.getByRole("button", { name: "Guardar lección" }).click();
  await expect(admin.getByRole("status").filter({ hasText: "Guardado" }).first()).toBeVisible();

  await admin.getByRole("button", { name: "Agregar pregunta" }).click();
  const q = admin.getByTestId("question-1");
  await q.getByTestId("prompt-es").fill("¿Qué color tenía el video?");
  await q.getByTestId("prompt-he").fill("איזה צבע היה בסרטון?");
  await q.getByTestId("options").fill("De colores\nNegro");
  await q.getByRole("radio", { name: "De colores" }).check();
  await admin.getByRole("button", { name: "Guardar evaluación" }).click();
  await expect(admin.getByText("Guardado").last()).toBeVisible();

  // 5. Desde Videos, elegir en qué lección se muestra el video.
  await admin.goto("/es/panel/admin/videos");
  const row = admin.getByTestId(`video-${videoTitle}`);
  await row.getByLabel("Se muestra en la lección").selectOption({ label: `Curso de prueba ${stamp} · Semana de prueba · Lección con video` });
  await row.getByTestId("assign-video").getByRole("button", { name: "Guardar" }).click();
  await expect(row.getByRole("status")).toHaveText("Guardado");
  await admin.reload();
  await expect(admin.getByTestId(`video-${videoTitle}`).getByLabel("Se muestra en la lección")).toHaveValue(/.+/);
  await adminContext.close();

  // 6. Un alumno nuevo mira el video y recién entonces rinde.
  await newStudent(page, "Mira Video");
  await page.goto(`/es/panel/curso/${courseId}`);
  await page.getByRole("link", { name: /Lección con video/ }).click();
  await expect(page.getByText("Mirá el video completo para habilitar la evaluación.")).toBeVisible();
  const video = page.getByTestId("lesson-video");
  await expect(video).toHaveAttribute("src", /\/api\/media\/local\/videos\/.+sig=/);
  await video.evaluate(async (element: HTMLVideoElement) => {
    element.muted = true;
    await element.play();
  });
  await expect(page.getByTestId("watch-status")).toHaveText("Video visto", { timeout: 20_000 });
  await page.getByRole("link", { name: "Hacer la evaluación" }).click();

  const extra: Question[] = [{
    id: "x", type: "choice", prompt: { es: "¿Qué color tenía el video?", he: "" }, explanation: { es: "", he: "" },
    options: [{ id: "a", text: "De colores" }, { id: "b", text: "Negro" }], correctOptionId: "a",
  }];
  await completeQuiz(page, { extra });
  await expect(page.getByText("¡Aprobaste!")).toBeVisible();
});

test("administrador: valida la evaluación antes de guardarla", async ({ browser, baseURL, viewport, isMobile }) => {
  test.skip(isMobile, "Se prueba en computadora.");
  const context = await browser.newContext({ baseURL, viewport, isMobile, hasTouch: !!isMobile, reducedMotion: "reduce" });
  const admin = await context.newPage();
  await login(admin, ADMIN);
  await expect(admin).toHaveURL(/panel\/admin$/);
  await admin.goto("/es/panel/admin/lecciones/a1-s2-l1");
  await admin.getByRole("button", { name: "Agregar pregunta" }).click();
  await admin.getByRole("button", { name: "Guardar evaluación" }).click();
  await expect(admin.locator(ALERT)).toContainText("Revisá las preguntas");
  await context.close();
});

test("el alumno sale y la sesión queda cerrada", async ({ page }) => {
  await newStudent(page, "Sale");
  await logout(page);
  await page.goto(LESSON_1);
  await expect(page).toHaveURL(/ingresar/);
});
