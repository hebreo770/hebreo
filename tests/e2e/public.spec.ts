import { expect, test } from "@playwright/test";

test("español se muestra de izquierda a derecha", async ({ page }) => {
  await page.goto("/es");
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Viví en español");
});

test("hebreo se muestra de derecha a izquierda", async ({ page }) => {
  await page.goto("/he");
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("תחיו בספרדית");
});

test("el selector cambia el idioma", async ({ page }) => {
  await page.goto("/es");
  await page.getByRole("link", { name: "עברית" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/he$/);
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
});

test("el idioma elegido se recuerda al volver al inicio", async ({ page }) => {
  await page.goto("/es");
  await page.goto("/");
  await expect(page).toHaveURL(/\/es$/);
});

test("una dirección inexistente muestra la página 404 traducida", async ({ page }) => {
  const response = await page.goto("/es/no-existe");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("no está en el mapa");
});

for (const locale of ["es", "he"]) {
  test(`la página ${locale} no se desborda horizontalmente`, async ({ page }) => {
    await page.goto(`/${locale}`);
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("no hay enlaces sin destino en la página pública", async ({ page }) => {
  await page.goto("/es");
  const hrefs = await page.locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  for (const href of hrefs) expect(href && href !== "#").toBeTruthy();
  const anchors = hrefs.filter((href) => href?.startsWith("#"));
  for (const anchor of anchors) await expect(page.locator(anchor!)).toHaveCount(1);
});

test("la sesión rechaza pedidos de otro sitio y tokens falsos", async ({ request, baseURL }) => {
  const foreign = await request.post("/api/session", {
    headers: { origin: "https://malicioso.com" },
    data: { idToken: "falso" },
  });
  expect(foreign.status()).toBe(403);

  const fake = await request.post("/api/session", {
    headers: { origin: baseURL! },
    data: { idToken: "falso" },
  });
  expect(fake.status()).toBe(401);
});
