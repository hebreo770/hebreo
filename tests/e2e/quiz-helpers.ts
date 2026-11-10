import { expect, type Page } from "@playwright/test";
import { A1_LESSONS } from "../../scripts/content/a1";
import type { Question } from "../../src/modules/academy/types";

/** Preguntas posibles: las de la lección indicada (varias lecciones repiten consignas). */
function pool(lessonId?: string, extra: Question[] = []): Question[] {
  const lessons = lessonId ? A1_LESSONS.filter((l) => l.id === lessonId) : A1_LESSONS;
  return [...lessons.flatMap((l) => l.quiz.questions), ...extra];
}

export async function currentQuestion(page: Page, questions: Question[]): Promise<Question> {
  const prompt = (await page.locator("main h2").first().innerText()).trim();
  const question = questions.find((q) => q.prompt.es === prompt);
  if (!question) throw new Error(`Pregunta desconocida: ${prompt}`);
  return question;
}

export async function answer(page: Page, question: Question, correct: boolean) {
  switch (question.type) {
    case "choice":
    case "translate":
    case "listen": {
      const option = correct
        ? question.options.find((o) => o.id === question.correctOptionId)!
        : question.options.find((o) => o.id !== question.correctOptionId)!;
      await page.getByRole("radio", { name: option.text, exact: true }).click();
      break;
    }
    case "fill":
      await page.getByLabel(/Escribí tu respuesta/).fill(correct ? question.accepted[0] : "xyz");
      break;
    case "order": {
      const bank = page.getByTestId("order-bank");
      const words = correct ? question.answer.split(" ") : await bank.locator("button").allInnerTexts();
      for (const word of words) await bank.getByRole("button", { name: word, exact: true }).first().click();
      break;
    }
    case "match":
      for (const [i, pair] of question.pairs.entries()) {
        const target = correct ? pair.right : question.pairs[(i + 1) % question.pairs.length].right;
        await page.locator("label", { hasText: pair.left }).locator("select").selectOption({ label: target });
      }
      break;
  }
  await page.getByRole("button", { name: "Comprobar" }).click();
  await expect(page.getByRole("status").filter({ hasText: correct ? "Correcto" : "No es correcto" })).toBeVisible();
}

/** Responde todas las preguntas que quedan. `wrongFirst` hace fallar la primera a propósito. */
export async function completeQuiz(
  page: Page,
  { wrongFirst = false, extra = [] as Question[], lessonId }: { wrongFirst?: boolean; extra?: Question[]; lessonId?: string } = {},
) {
  const questions = pool(lessonId, extra);
  const counter = page.getByText(/Pregunta \d+ de \d+/);
  let first = true;
  for (;;) {
    await expect(counter).toBeVisible();
    const question = await currentQuestion(page, questions);
    const correct = !(wrongFirst && first);
    await answer(page, question, correct);
    if (!correct) await expect(page.getByText(question.explanation.es)).toBeVisible();
    first = false;
    const finish = page.getByRole("button", { name: "Ver resultado" });
    if (await finish.isVisible()) {
      await finish.click();
      return;
    }
    // Espera a que aparezca la pregunta siguiente antes de leerla.
    const before = await counter.innerText();
    await page.getByRole("button", { name: "Siguiente" }).click();
    await expect(counter).not.toHaveText(before);
  }
}
