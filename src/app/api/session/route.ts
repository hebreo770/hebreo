import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { panelPath, safeNextPath } from "@/modules/auth/roles";
import { SESSION_COOKIE, SESSION_MAX_AGE_MS } from "@/modules/auth/session";
import { adminAuth } from "@/modules/firebase/admin";
import { DEFAULT_LOCALE, LOCALES } from "@/modules/i18n/config";
import { logError } from "@/modules/observability/logger";
import { ensureUser } from "@/modules/users/repository";
import { sendVerificationEmail } from "@/modules/users/verification";

const bodySchema = z.object({
  idToken: z.string().min(1).max(5000),
  displayName: z.string().trim().min(1).max(60).optional(),
  locale: z.enum(LOCALES).optional(),
  next: z.string().max(200).optional(),
  acceptedTerms: z.string().max(40).optional(),
});

const MAX_TOKEN_AGE_SECONDS = 5 * 60;

function isSameOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  return !!origin && origin === request.nextUrl.origin;
}

/** Cambia la prueba de contraseña de Firebase por una cookie de sesión protegida. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const { idToken, displayName, locale, next, acceptedTerms } = parsed.data;

  let decoded;
  try {
    decoded = await adminAuth().verifyIdToken(idToken, true);
  } catch {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  if (Date.now() / 1000 - decoded.auth_time > MAX_TOKEN_AGE_SECONDS || !decoded.email) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  try {
    const { user, created } = await ensureUser({
      uid: decoded.uid,
      email: decoded.email,
      displayName: displayName ?? decoded.email.split("@")[0],
      locale: locale ?? DEFAULT_LOCALE,
      acceptedTerms,
      emailVerified: decoded.email_verified === true,
    });
    // Cuenta nueva: se manda el enlace para verificar el correo (después de responder).
    if (created && !user.emailVerified) after(() => sendVerificationEmail(user.uid));
    if (user.status !== "active") return NextResponse.json({ error: "blocked" }, { status: 403 });

    const sessionCookie = await adminAuth().createSessionCookie(idToken, {
      expiresIn: SESSION_MAX_AGE_MS,
    });
    const response = NextResponse.json({
      redirectTo: safeNextPath(next) ?? panelPath(user.locale, user.role),
    });
    response.cookies.set(SESSION_COOKIE, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_MS / 1000,
    });
    return response;
  } catch (error) {
    logError("auth.createSession", error);
    return NextResponse.json({ error: "server" }, { status: 500 });
  }
}
