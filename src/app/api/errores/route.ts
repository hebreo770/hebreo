import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { logError } from "@/modules/observability/logger";
import { allowAction } from "@/modules/security/limits";
import { isSameOrigin } from "@/modules/security/origin";

const schema = z.object({
  message: z.string().max(500),
  digest: z.string().max(100).optional(),
  path: z.string().max(200).optional(),
});

/**
 * Errores que ocurren en el navegador de los alumnos. Se guardan junto a los del servidor
 * (sin datos personales) y con límite por conexión para que nadie llene la base.
 */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const ip = (request.headers.get("x-forwarded-for") ?? "local").split(",")[0].trim().replace(/[^\w.:-]/g, "") || "local";
  if (!(await allowAction(`ip-${ip}`, "clientError").catch(() => false))) return NextResponse.json({ ok: false }, { status: 429 });
  const { message, digest, path } = parsed.data;
  // La ruta sin parámetros: puede llevar identificadores.
  logError("browser", new Error(message), { digest: digest ?? null, path: (path ?? "").split("?")[0] });
  return NextResponse.json({ ok: true });
}
