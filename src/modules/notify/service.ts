import "server-only";
import { FieldValue, Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import { after } from "next/server";
import { adminDb } from "@/modules/firebase/admin";
import { DEFAULT_LOCALE, hasLocale, type Locale } from "@/modules/i18n/config";
import { getDictionary } from "@/modules/i18n/dictionary";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import { logError } from "@/modules/observability/logger";
import { emailHtml, emailProvider, sendEmail } from "./email";
import { isNotificationType, mergePrefs, wants, type AppNotification, type NotificationParams, type NotificationType } from "./types";

export const notificationsCol = () => adminDb().collection("notifications");
const DEFAULT_TZ = "Asia/Jerusalem";

/** Completa el texto de un aviso. El parámetro `at` (una fecha) se muestra en la zona horaria indicada. */
export function renderNotification(messages: Messages, locale: Locale, type: NotificationType, params: NotificationParams, timeZone: string) {
  const vars: Record<string, string | number> = { ...params };
  if (typeof params.at === "string") {
    try {
      vars.when = new Intl.DateTimeFormat(locale, { timeZone, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(params.at));
    } catch {
      vars.when = params.at;
    }
  }
  if (typeof params.date === "string") {
    vars.date = new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone }).format(new Date(params.date));
  }
  // Algunos parámetros vienen en los dos idiomas: "title_es" / "title_he".
  for (const [key, value] of Object.entries(params)) {
    const match = /^(.+)_(es|he)$/.exec(key);
    if (match && match[2] === locale) vars[match[1]] = value;
  }
  return {
    title: formatMessage(messages[`notify.${type}.title`] ?? type, vars),
    body: formatMessage(messages[`notify.${type}.body`] ?? "", vars),
  };
}

/**
 * Crea un aviso para una persona: en el sitio y/o por correo, según lo que eligió.
 * Nunca hace fallar la acción que lo originó.
 */
export async function notify(uid: string, type: NotificationType, params: NotificationParams = {}, path: string | null = null) {
  try {
    const userSnap = await adminDb().collection("users").doc(uid).get();
    const user = userSnap.data();
    if (!user || user.status === "blocked") return;
    const prefs = mergePrefs(user.notifyPrefs);
    const locale: Locale = hasLocale(user.locale) ? user.locale : DEFAULT_LOCALE;

    if (wants(prefs, type, "inApp")) {
      await notificationsCol().add({ uid, type, params, path, read: false, createdAt: FieldValue.serverTimestamp() });
    }
    // Por correo solo a direcciones verificadas (en la PC se guardan igual en la carpeta de prueba).
    const canEmail = user.emailVerified === true || emailProvider() === "outbox";
    if (wants(prefs, type, "email") && user.email && canEmail) {
      const messages = await getDictionary(locale);
      const timeZone = typeof params.tz === "string" ? params.tz : DEFAULT_TZ;
      const { title, body } = renderNotification(messages, locale, type, params, timeZone);
      const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
      const url = `${base}/${locale}${path ?? "/panel"}`;
      const footer = messages["notify.emailFooter"] ?? "";
      await sendEmail({
        to: user.email,
        subject: title,
        html: emailHtml({ locale, brand: messages["brand.name"] ?? "Viví", title, body, cta: messages["notify.emailCta"] ?? "Abrir", url, footer }),
        text: `${title}\n\n${body}\n\n${url}\n\n${footer}`,
      });
    }
  } catch (error) {
    logError("notify.send", error, { type });
  }
}

/** Igual que notify, pero después de responder: el alumno no espera a que salga el correo. */
export function notifyLater(uid: string, type: NotificationType, params: NotificationParams = {}, path: string | null = null) {
  after(() => notify(uid, type, params, path));
}

/** Avisa a todos los administradores (por ejemplo, un pedido de plan). */
export function notifyAdminsLater(type: NotificationType, params: NotificationParams = {}, path: string | null = null) {
  after(async () => {
    const admins = await adminDb().collection("users").where("role", "==", "admin").limit(20).get();
    await Promise.all(admins.docs.map((doc) => notify(doc.id, type, params, path)));
  });
}

function toNotification(snap: DocumentSnapshot): AppNotification | null {
  const d = snap.data();
  if (!d || !isNotificationType(d.type)) return null;
  return {
    id: snap.id,
    type: d.type,
    params: d.params ?? {},
    path: d.path ?? null,
    read: !!d.read,
    createdAt: d.createdAt instanceof Timestamp ? d.createdAt.toDate().toISOString() : null,
  };
}

export async function listNotifications(uid: string, limit = 40) {
  const snap = await notificationsCol().where("uid", "==", uid).orderBy("createdAt", "desc").limit(limit).get();
  return snap.docs.map(toNotification).filter((n): n is AppNotification => n !== null);
}

export async function unreadCount(uid: string) {
  return (await notificationsCol().where("uid", "==", uid).where("read", "==", false).count().get()).data().count;
}
