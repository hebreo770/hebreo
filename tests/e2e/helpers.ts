import { expect, type Page } from "@playwright/test";

// Next.js agrega su propio aviso con rol alert fuera de <main>.
export const ALERT = "main [role=alert]";
export const PASSWORD = "Prueba1234";
export const ADMIN = "admin@prueba.local";
export const TEACHER = "profesor@prueba.local";
export const STUDENT = "alumno@prueba.local";

export function uniqueEmail(prefix: string) {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1000)}@prueba.local`;
}

export async function login(page: Page, email: string, password = PASSWORD, locale = "es") {
  await page.goto(`/${locale}/ingresar`);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator('button[type="submit"]').click();
}

export async function signup(page: Page, name: string, email: string, password = PASSWORD) {
  await page.goto("/es/registro");
  await page.locator("#name").fill(name);
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator('input[name="terms"]').check();
  await page.getByRole("button", { name: "Crear mi cuenta" }).click();
}

export async function logout(page: Page) {
  await page.getByRole("button", { name: /Salir|יציאה/ }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/(es|he)$/);
}
