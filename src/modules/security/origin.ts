import type { NextRequest } from "next/server";
import { siteUrl } from "@/modules/seo/site";

/**
 * ¿El pedido viene de una página de este mismo sitio? Protege las rutas que reciben datos
 * contra formularios armados en otros sitios.
 *
 * Detrás del intermediario de Render (o Vercel), el servidor se ve a sí mismo como
 * localhost:10000, así que también se acepta la dirección pública: la configurada
 * (APP_URL / RENDER_EXTERNAL_URL) y la que el intermediario informa en sus cabeceras.
 */
export function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  return allowedOrigins(request).has(origin);
}

/** La dirección pública con la que llegó el pedido (la que ve el navegador). */
export function publicOrigin(request: Request): string {
  const own = new URL(request.url);
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))?.split(",")[0].trim();
  const proto = (request.headers.get("x-forwarded-proto") ?? own.protocol.replace(":", "")).split(",")[0].trim();
  if (host && /^[\w.-]+(:\d+)?$/.test(host) && (proto === "https" || proto === "http")) return `${proto}://${host}`;
  return own.origin;
}

function allowedOrigins(request: NextRequest): Set<string> {
  const allowed = new Set<string>([request.nextUrl.origin, publicOrigin(request)]);
  try {
    allowed.add(new URL(siteUrl()).origin);
  } catch {
    // APP_URL mal escrita: se ignora.
  }
  return allowed;
}
