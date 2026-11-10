"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionUser, requestLocale, requireUser, SESSION_COOKIE } from "@/modules/auth/session";
import { adminAuth } from "@/modules/firebase/admin";
import { LOCALES } from "@/modules/i18n/config";
import { logError } from "@/modules/observability/logger";
import { updateProfile } from "./repository";

export type ActionState = { status: "idle" | "ok" | "error"; error?: string };

const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(60),
  locale: z.enum(LOCALES),
});

export async function updateProfileAction(_: ActionState, form: FormData): Promise<ActionState> {
  const current = await requestLocale();
  const user = await requireUser(current);
  const parsed = profileSchema.safeParse({
    displayName: form.get("displayName"),
    locale: form.get("locale"),
  });
  if (!parsed.success) return { status: "error", error: "profile.errorName" };

  try {
    await updateProfile(user.uid, parsed.data);
  } catch (error) {
    logError("users.updateProfile", error);
    return { status: "error", error: "common.error" };
  }
  // Refresca nombre e idioma en el formulario y en la barra lateral.
  revalidatePath("/[lang]/panel", "layout");
  if (parsed.data.locale !== current) redirect(`/${parsed.data.locale}/panel/perfil`);
  return { status: "ok" };
}

export async function logoutAction() {
  const locale = await requestLocale();
  const user = await getSessionUser();
  if (user) {
    // Cierra también las sesiones abiertas en otros dispositivos.
    await adminAuth().revokeRefreshTokens(user.uid).catch((error) => logError("auth.logout", error));
  }
  (await cookies()).delete(SESSION_COOKIE);
  redirect(`/${locale}`);
}
