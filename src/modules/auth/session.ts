import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { adminAuth } from "@/modules/firebase/admin";
import { DEFAULT_LOCALE, hasLocale, LOCALE_COOKIE, type Locale } from "@/modules/i18n/config";
import { getUser, type AppUser } from "@/modules/users/repository";
import { panelPath, type Role } from "./roles";

export const SESSION_COOKIE = "session";
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Usuario de la sesión actual. Verifica la cookie contra Firebase y lee su rol y estado. */
export const getSessionUser = cache(async (): Promise<AppUser | null> => {
  const cookie = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!cookie) return null;

  let uid: string;
  try {
    // checkRevoked: una cuenta suspendida pierde el acceso de inmediato.
    uid = (await adminAuth().verifySessionCookie(cookie, true)).uid;
  } catch {
    return null;
  }

  const user = await getUser(uid);
  return user && user.status === "active" ? user : null;
});

export async function requestLocale(): Promise<Locale> {
  const value = (await cookies()).get(LOCALE_COOKIE)?.value;
  return hasLocale(value) ? value : DEFAULT_LOCALE;
}

export async function requireUser(locale: Locale): Promise<AppUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/${locale}/ingresar`);
  return user;
}

/** Puerta de cada página y acción protegida. El rol se comprueba siempre en el servidor. */
export async function requireRole(locale: Locale, roles: readonly Role[]): Promise<AppUser> {
  const user = await requireUser(locale);
  if (!roles.includes(user.role)) redirect(panelPath(locale, user.role));
  return user;
}
