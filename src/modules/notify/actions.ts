"use server";

import { revalidatePath } from "next/cache";
import { requestLocale, requireUser } from "@/modules/auth/session";
import { adminDb } from "@/modules/firebase/admin";
import { logError } from "@/modules/observability/logger";
import { notificationsCol } from "./service";
import { CATEGORIES, type Prefs } from "./types";

export type PrefsState = { status: "idle" | "ok" | "error"; n: number };

export async function markAllReadAction(): Promise<void> {
  const user = await requireUser(await requestLocale());
  const unread = await notificationsCol().where("uid", "==", user.uid).where("read", "==", false).limit(400).get();
  if (unread.empty) return;
  const batch = adminDb().batch();
  unread.docs.forEach((doc) => batch.update(doc.ref, { read: true }));
  await batch.commit();
  revalidatePath("/[lang]/panel", "layout");
}

export async function savePrefsAction(prev: PrefsState, form: FormData): Promise<PrefsState> {
  const user = await requireUser(await requestLocale());
  const prefs = Object.fromEntries(
    CATEGORIES.map((category) => [category, { inApp: form.get(`${category}.inApp`) === "on", email: form.get(`${category}.email`) === "on" }]),
  ) as Prefs;
  try {
    await adminDb().collection("users").doc(user.uid).update({ notifyPrefs: prefs });
  } catch (error) {
    logError("notify.prefs", error);
    return { status: "error", n: prev.n + 1 };
  }
  revalidatePath("/[lang]/panel/avisos", "page");
  return { status: "ok", n: prev.n + 1 };
}
