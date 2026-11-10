/** Dirección pública del sitio (APP_URL). En la PC, localhost. */
export function siteUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
}
