import { defineConfig } from "@playwright/test";

const PORT = 3100;

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  timeout: 60_000,
  // El servidor de desarrollo compila cada pantalla la primera vez que se abre.
  expect: { timeout: 15_000 },
  workers: 1,
  fullyParallel: false,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Usa el navegador ya instalado en Windows para no descargar otro.
    channel: process.env.PW_CHANNEL ?? "msedge",
    trace: "retain-on-failure",
    // Sin desplazamiento animado: si la página se mueve mientras la prueba toca un botón, le pifia.
    // El sitio respeta "menos movimiento" igual que en el teléfono de quien lo elige.
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    { name: "computadora", use: { viewport: { width: 1280, height: 800 } } },
    { name: "celular", use: { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true } },
  ],
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/es`,
    reuseExistingServer: true,
    // Las pruebas automáticas no dependen de la IA local: los personajes usan reglas.
    env: { AI_PROVIDER: "off", STT_PROVIDER: "off", TTS_PROVIDER: "browser" },
    timeout: 180_000,
  },
});
