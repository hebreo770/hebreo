import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { getApps, initializeApp } from "firebase-admin/app";
import { Timestamp, getFirestore } from "firebase-admin/firestore";
import { dayKey, zonedToUtc } from "../../src/modules/calls/rules";
import { ADMIN, login, signup, TEACHER, uniqueEmail } from "./helpers";

const AR = "America/Argentina/Buenos_Aires";
const IL = "Asia/Jerusalem";

/** Acceso directo al simulador para "adelantar el reloj": la llamada pasa a haber ocurrido. */
function emulatorDb() {
  const app = getApps().find((a) => a.name === "e2e") ?? initializeApp({ projectId: "demo-academia" }, "e2e");
  return getFirestore(app);
}

async function contextIn(browser: Browser, timezoneId: string, opts: { baseURL?: string; viewport: { width: number; height: number } | null; isMobile: boolean }) {
  return browser.newContext({ baseURL: opts.baseURL, viewport: opts.viewport, isMobile: opts.isMobile, timezoneId, hasTouch: !!opts.isMobile, reducedMotion: "reduce" });
}

/** Espera a que el navegador le haya dicho al servidor su zona horaria. */
async function zoneSynced(context: BrowserContext, zone: string) {
  // El navegador puede usar un alias (America/Buenos_Aires): alcanza con la ciudad.
  const city = zone.split("/").pop()!;
  await expect.poll(async () => decodeURIComponent((await context.cookies()).find((c) => c.name === "tz")?.value ?? "")).toContain(city);
}

async function setRequireWeek(page: Page, value: boolean) {
  await page.goto("/es/panel/profesor/agenda");
  const box = page.getByTestId("call-settings").getByRole("checkbox");
  if ((await box.isChecked()) !== value) await box.setChecked(value);
  await page.getByTestId("call-settings").getByRole("button", { name: "Guardar" }).click();
  await expect(page.getByTestId("call-settings").getByRole("status")).toHaveText("Guardado");
}

test("videollamadas: horarios en dos zonas, reserva, cambio, encuentro grupal, cierre con actividad", async ({ browser, baseURL, viewport, isMobile }, testInfo) => {
  test.setTimeout(240_000);
  const opts = { baseURL, viewport, isMobile };
  // Cada proyecto usa otra hora para no chocar con los horarios del otro.
  const hour = testInfo.project.name === "celular" ? "14:00" : "10:00";
  const studentName = testInfo.project.name === "celular" ? "Dafna Celu" : "Dafna Compu";
  const groupHour = testInfo.project.name === "celular" ? "16:00" : "12:00";
  const tomorrow = dayKey(new Date(Date.now() + 86_400_000), AR);
  const start = zonedToUtc(tomorrow, hour, AR)!;
  const inIsrael = new Intl.DateTimeFormat("es", { timeZone: IL, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(start);

  // El alumno nuevo, en Israel: con la condición por defecto, primero tiene que completar una semana.
  const studentContext = await contextIn(browser, IL, opts);
  const student = await studentContext.newPage();
  const studentEmail = uniqueEmail("dafna");
  await signup(student, studentName, studentEmail);
  await expect(student).toHaveURL(/panel\/alumno/);
  await zoneSynced(studentContext, IL);
  await student.goto("/es/panel/llamadas");
  // Con el plan gratuito no hay llamadas individuales.
  await expect(student.getByTestId("plan-calls")).toContainText("no incluye videollamadas individuales");

  // El profesor, en Buenos Aires: carga su sala y ofrece horarios.
  const teacherContext = await contextIn(browser, AR, opts);
  const teacher = await teacherContext.newPage();
  await login(teacher, TEACHER);
  await expect(teacher).toHaveURL(/panel\/profesor/);
  await zoneSynced(teacherContext, AR);
  await teacher.goto("/es/panel/profesor/agenda");
  await teacher.getByLabel("Enlace de tu sala (Google Meet o Zoom)").fill("https://meet.google.com/abc-defg-hij");
  await teacher.getByTestId("meeting-link-form").getByRole("button", { name: "Guardar" }).click();
  await expect(teacher.getByTestId("meeting-link-form").getByRole("status")).toHaveText("Guardado");

  const slotForm = teacher.getByTestId("slot-form");
  await slotForm.getByLabel("Fecha").fill(tomorrow);
  await slotForm.getByLabel(/^Hora/).fill(hour);
  await slotForm.getByLabel("Repetir").selectOption("2");
  await slotForm.getByRole("button", { name: "Agregar horarios" }).click();
  await expect(slotForm.getByRole("status")).toHaveText("Listo: 2 horarios nuevos.");
  // El mismo horario otra vez se rechaza.
  await slotForm.getByLabel("Fecha").fill(tomorrow);
  await slotForm.getByLabel(/^Hora/).fill(hour);
  await slotForm.getByRole("button", { name: "Agregar horarios" }).click();
  await expect(slotForm.getByRole("alert")).toHaveText("Ya tenés otro horario a esa hora.");

  const groupTitle = `Charla libre ${testInfo.project.name} ${Date.now() % 10000}`;
  await slotForm.getByText("Grupal", { exact: true }).click();
  await slotForm.getByLabel("Tema del encuentro").fill(groupTitle);
  await slotForm.getByLabel("Fecha").fill(tomorrow);
  await slotForm.getByLabel(/^Hora/).fill(groupHour);
  await slotForm.getByRole("button", { name: "Agregar horarios" }).click();
  await expect(slotForm.getByRole("status")).toHaveText("Listo: 1 horarios nuevos.");
  await expect(teacher.getByTestId("my-slot").filter({ hasText: groupTitle })).toBeVisible();

  const adminContext = await contextIn(browser, AR, opts);
  const admin = await adminContext.newPage();
  await login(admin, ADMIN);
  await expect(admin).toHaveURL(/panel\/admin/);
  // Le asigna el plan con profesor; con la condición por defecto, igual le falta completar una semana.
  await admin.goto("/es/panel/admin/planes");
  const assign = admin.getByTestId("assign-plan");
  await assign.getByLabel("Correo del alumno").fill(studentEmail);
  await assign.getByLabel("Plan").selectOption({ label: "Academia + Profesor" });
  await assign.getByRole("button", { name: "Asignar" }).click();
  await expect(assign.getByRole("status")).toHaveText("Plan asignado.");
  await student.goto("/es/panel/llamadas");
  await expect(student.getByTestId("need-week")).toBeVisible();
  // El administrador decide que no hace falta la semana completa.
  await setRequireWeek(admin, false);

  try {
    // El alumno ve el horario en su hora de Israel y reserva.
    await student.goto("/es/panel/llamadas");
    await expect(student.getByTestId("need-week")).toHaveCount(0);
    const slot = student.getByTestId("slot").filter({ hasText: inIsrael }).filter({ hasText: "Profe de Prueba" }).first();
    await slot.getByRole("button", { name: "Reservar" }).click();
    await student.getByRole("dialog").getByLabel("¿Qué te gustaría practicar? (opcional)").fill("Quiero practicar los verbos");
    await student.getByRole("dialog").getByRole("button", { name: "Confirmar" }).click();
    const upcoming = student.getByTestId("upcoming-call");
    await expect(upcoming).toHaveCount(1);
    await expect(upcoming).toContainText("Con Profe de Prueba");
    await expect(upcoming).toContainText(inIsrael);
    // Una llamada individual a la vez.
    await expect(student.getByText("Ya tenés una llamada reservada.")).toBeVisible();

    // La sala todavía no está abierta: el enlace no se entrega.
    const calendarHref = await upcoming.getByRole("link", { name: "Agregar a mi calendario" }).getAttribute("href");
    const firstId = calendarHref!.split("/")[3];
    const ics = await student.request.get(calendarHref!);
    expect(ics.headers()["content-type"]).toContain("text/calendar");
    expect(await ics.text()).toContain(`DTSTART:${start.toISOString().replace(/[-:]/g, "").replace(".000", "")}`);
    await student.goto(`/api/llamadas/${firstId}/entrar`);
    await expect(student).toHaveURL(/sala=cerrada/);
    await expect(student.getByText("La sala todavía no está abierta.")).toBeVisible();

    // Cambia al mismo horario de la semana siguiente.
    await student.getByTestId("upcoming-call").getByRole("link", { name: "Cambiar horario" }).click();
    await expect(student.getByRole("heading", { name: "Elegí el nuevo horario" })).toBeVisible();
    await student.getByTestId("slot").filter({ hasText: inIsrael }).filter({ hasText: "Profe de Prueba" }).first().getByRole("button", { name: "Cambiar a este horario" }).click();
    await student.getByRole("dialog").getByRole("button", { name: "Confirmar" }).click();
    await expect(student.getByRole("heading", { name: "Horarios libres" })).toBeVisible();
    await expect(student.getByTestId("upcoming-call")).toHaveCount(1);
    await expect(student.getByTestId("history-call").first()).toContainText("Cancelada");

    // Se anota al encuentro grupal.
    const group = student.getByTestId("group-slot").filter({ hasText: groupTitle });
    await group.getByRole("button", { name: "Anotarme" }).click();
    await student.getByRole("dialog").getByRole("button", { name: "Confirmar" }).click();
    await expect(group).toContainText("Anotado");
    await expect(student.getByTestId("upcoming-call")).toHaveCount(2);

    // Al profesor le llegan los avisos de la reserva y del cambio, con la hora de Buenos Aires.
    await teacher.goto("/es/panel/avisos");
    // (También llega el aviso del encuentro grupal: se busca el de la hora de la llamada individual.)
    await expect(teacher.getByTestId("notification").filter({ hasText: `${studentName} reservó una llamada` }).filter({ hasText: hour })).toHaveCount(1);
    await expect(teacher.getByTestId("notification").filter({ hasText: `${studentName} reservó una llamada` }).filter({ hasText: groupHour })).toHaveCount(1);
    await expect(teacher.getByTestId("notification").filter({ hasText: `${studentName} pasó la llamada` }).filter({ hasText: hour })).toHaveCount(1);

    // El profesor ve la llamada, con el objetivo y lo que el alumno quiere practicar.
    await teacher.goto("/es/panel/profesor/agenda");
    const booking = teacher.getByTestId("teacher-booking").filter({ hasText: studentName }).filter({ hasNotText: groupTitle });
    await expect(booking).toContainText(hour);
    await booking.getByRole("link", { name: "Preparar" }).click();
    await expect(teacher.getByTestId("call-brief")).toContainText("«Quiero practicar los verbos»");
    await expect(teacher.getByTestId("skills")).toContainText("Construcción de frases");
    await expect(teacher.getByText("Cuando empiece la llamada")).toBeVisible();
    const bookingId = teacher.url().split("/").pop()!;

    // Pasa el tiempo: la llamada ya ocurrió.
    const now = Date.now();
    await emulatorDb().collection("bookings").doc(bookingId).update({ startAt: Timestamp.fromMillis(now - 50 * 60_000), endAt: Timestamp.fromMillis(now - 5 * 60_000) });

    await teacher.goto("/es/panel/profesor/agenda");
    await teacher.getByTestId("call-to-close").filter({ hasText: studentName }).getByRole("link", { name: "Cerrar la llamada" }).click();
    const close = teacher.getByTestId("close-call");
    await close.getByLabel("Observaciones").fill("Le cuesta formular preguntas. Repasamos qué, dónde y cuánto.");
    await close.getByLabel("Actividad de refuerzo").selectOption({ label: "Practicar construcción de frases en la ciudad" });
    await close.getByLabel("Mensaje para el alumno (opcional)").fill("Hacé tres preguntas a Marta");
    await close.getByRole("button", { name: "Cerrar la llamada" }).click();
    await expect(teacher.getByText("Le cuesta formular preguntas.").first()).toBeVisible();
    await expect(teacher.getByText("Hecha").first()).toBeVisible();

    // Las observaciones quedan en el seguimiento del alumno.
    await teacher.getByRole("link", { name: "Informe completo" }).click();
    await expect(teacher.getByTestId("notes")).toContainText("Le cuesta formular preguntas.");
    await expect(teacher.getByTestId("teacher-assignments")).toContainText("Practicar construcción de frases en la ciudad");

    // El alumno recibe la actividad en su inicio y en sus llamadas.
    await student.goto("/es/panel/alumno");
    await expect(student.getByTestId("recommended")).toContainText("Te la recomendó Profe de Prueba");
    await student.goto("/es/panel/llamadas");
    const task = student.getByTestId("assignment").filter({ hasText: "Hacé tres preguntas a Marta" });
    await task.getByRole("button", { name: "Ya lo hice" }).click();
    await expect(task).toContainText("Hecha");
    await expect(student.getByTestId("history-call").filter({ hasText: "Hecha" })).toHaveCount(1);
  } finally {
    await setRequireWeek(admin, true);
    await Promise.all([studentContext.close(), teacherContext.close(), adminContext.close()]);
  }
});
