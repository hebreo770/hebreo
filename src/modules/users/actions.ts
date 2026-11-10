"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getSessionUser, requestLocale, requireUser, SESSION_COOKIE } from "@/modules/auth/session";
import { adminAuth } from "@/modules/firebase/admin";
import { LOCALES } from "@/modules/i18n/config";
import { logError } from "@/modules/observability/logger";
import { getDictionary } from "@/modules/i18n/dictionary";
import { allowAction } from "@/modules/security/limits";
import { deleteUserData } from "./data";
import { syncEmailVerified, updateProfile, writeAudit } from "./repository";
import { sendVerificationEmail } from "./verification";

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

export async function resendVerificationAction(prev: ActionState): Promise<ActionState> {
  const user = await requireUser(await requestLocale());
  if (await syncEmailVerified(user)) return { status: "ok" };
  if (!(await allowAction(user.uid, "verification"))) return { status: "error", error: "common.tooMany" };
  const sent = await sendVerificationEmail(user.uid);
  return sent ? { status: "ok" } : { ...prev, status: "error", error: "common.error" };
}

/**
 * Borra la cuenta y los datos personales. Solo alumnos: el equipo (profesor o administrador)
 * tiene que pedirlo a otro administrador para no dejar la academia sin responsables.
 */
export async function deleteAccountAction(_: ActionState, form: FormData): Promise<ActionState> {
  const locale = await requestLocale();
  const user = await requireUser(locale);
  if (user.role !== "student") return { status: "error", error: "profile.deleteStaff" };
  const messages = await getDictionary(locale);
  const word = String(form.get("confirm") ?? "").trim().toUpperCase();
  if (word !== messages["profile.deleteWord"].toUpperCase()) return { status: "error", error: "profile.deleteWordError" };
  try {
    await deleteUserData(user.uid);
    await writeAudit({ actorUid: user.uid, action: "user.deleteSelf", target: user.uid });
  } catch (error) {
    logError("users.deleteAccount", error);
    return { status: "error", error: "common.error" };
  }
  (await cookies()).delete(SESSION_COOKIE);
  redirect(`/${locale}?cuenta=eliminada`);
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
