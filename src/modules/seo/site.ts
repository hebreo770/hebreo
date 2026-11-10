/**
 * Dirección pública del sitio. APP_URL si está configurada; si no, la que Render
 * le da al servicio (RENDER_EXTERNAL_URL). En la PC, localhost.
 */
export function siteUrl(): string {
  return (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || "http://localhost:3000").replace(/\/$/, "");
}
