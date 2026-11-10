"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { ROLES } from "@/modules/auth/roles";
import { requestLocale, requireRole } from "@/modules/auth/session";
import { LOCALES, type Locale } from "@/modules/i18n/config";
import { translationsDoc, translationsTag } from "@/modules/i18n/dictionary";
import { placeholdersOf, type Messages } from "@/modules/i18n/format";
import { DEFAULT_MESSAGES, isMessageKey } from "@/modules/i18n/messages";
import { adminDb } from "@/modules/firebase/admin";
import { logError } from "@/modules/observability/logger";
import { setUserBlocked, setUserRole, writeAudit } from "@/modules/users/repository";
import type { ActionState } from "@/modules/users/actions";

async function requireAdmin() {
  return requireRole(await requestLocale(), ["admin"]);
}

const roleSchema = z.object({ uid: z.string().min(1), role: z.enum(ROLES) });

export async function changeRoleAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = roleSchema.safeParse({ uid: form.get("uid"), role: form.get("role") });
  if (!parsed.success) return { status: "error", error: "common.error" };
  // Evita que un administrador se deje a sí mismo sin acceso.
  if (parsed.data.uid === admin.uid) return { status: "error", error: "users.errorSelf" };

  try {
    await setUserRole(parsed.data.uid, parsed.data.role);
    await writeAudit({
      actorUid: admin.uid,
      action: "user.changeRole",
      target: parsed.data.uid,
      detail: parsed.data.role,
    });
  } catch (error) {
    logError("admin.changeRole", error);
    return { status: "error", error: "common.error" };
  }
  revalidatePath("/[lang]/panel/admin/usuarios", "page");
  return { status: "ok" };
}

const blockSchema = z.object({ uid: z.string().min(1), blocked: z.enum(["true", "false"]) });

export async function setBlockedAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = blockSchema.safeParse({ uid: form.get("uid"), blocked: form.get("blocked") });
  if (!parsed.success) return { status: "error", error: "common.error" };
  if (parsed.data.uid === admin.uid) return { status: "error", error: "users.errorSelf" };

  try {
    const blocked = parsed.data.blocked === "true";
    await setUserBlocked(parsed.data.uid, blocked);
    await writeAudit({
      actorUid: admin.uid,
      action: blocked ? "user.block" : "user.unblock",
      target: parsed.data.uid,
    });
  } catch (error) {
    logError("admin.setBlocked", error);
    return { status: "error", error: "common.error" };
  }
  revalidatePath("/[lang]/panel/admin/usuarios", "page");
  return { status: "ok" };
}

const translationSchema = z.object({
  key: z.string().refine(isMessageKey),
  locale: z.enum(LOCALES),
  value: z.string().trim().min(1).max(1000),
});

async function writeOverride(locale: Locale, key: string, value: string | null) {
  const ref = translationsDoc(locale);
  await adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const values: Messages = { ...(snap.data()?.values ?? {}) };
    if (value === null) delete values[key];
    else values[key] = value;
    tx.set(ref, { values });
  });
  updateTag(translationsTag(locale));
}

export async function saveTranslationAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = translationSchema.safeParse({
    key: form.get("key"),
    locale: form.get("locale"),
    value: form.get("value"),
  });
  if (!parsed.success) return { status: "error", error: "translations.errorLength" };

  const { key, locale, value } = parsed.data;
  const original = DEFAULT_MESSAGES[locale][key as keyof (typeof DEFAULT_MESSAGES)[Locale]];
  if (placeholdersOf(value).join() !== placeholdersOf(original).join()) {
    return { status: "error", error: "translations.errorPlaceholders" };
  }

  try {
    await writeOverride(locale, key, value === original ? null : value);
    await writeAudit({ actorUid: admin.uid, action: "translation.save", target: `${locale}:${key}` });
  } catch (error) {
    logError("admin.saveTranslation", error);
    return { status: "error", error: "common.error" };
  }
  revalidatePath("/[lang]", "layout");
  return { status: "ok" };
}

const restoreSchema = translationSchema.omit({ value: true });

export async function restoreTranslationAction(_: ActionState, form: FormData): Promise<ActionState> {
  const admin = await requireAdmin();
  const parsed = restoreSchema.safeParse({ key: form.get("key"), locale: form.get("locale") });
  if (!parsed.success) return { status: "error", error: "common.error" };

  try {
    await writeOverride(parsed.data.locale, parsed.data.key, null);
    await writeAudit({
      actorUid: admin.uid,
      action: "translation.restore",
      target: `${parsed.data.locale}:${parsed.data.key}`,
    });
  } catch (error) {
    logError("admin.restoreTranslation", error);
    return { status: "error", error: "common.error" };
  }
  revalidatePath("/[lang]", "layout");
  return { status: "ok" };
}
