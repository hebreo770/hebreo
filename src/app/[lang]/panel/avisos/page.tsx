import Link from "next/link";
import { after } from "next/server";
import { requireUser } from "@/modules/auth/session";
import { requestTimeZone } from "@/modules/calls/time";
import { timeAgo } from "@/modules/community/ui";
import { adminDb } from "@/modules/firebase/admin";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";
import { emailProvider } from "@/modules/notify/email";
import { PrefsForm } from "@/modules/notify/PrefsForm";
import { listNotifications, notificationsCol, renderNotification } from "@/modules/notify/service";
import { mergePrefs } from "@/modules/notify/types";

export default async function NotificationsPage({ params }: PageProps<"/[lang]/panel/avisos">) {
  const locale = await localeFrom(params);
  const user = await requireUser(locale);
  const [messages, tz, items, userDoc] = await Promise.all([
    getDictionary(locale),
    requestTimeZone(),
    listNotifications(user.uid),
    adminDb().collection("users").doc(user.uid).get(),
  ]);
  const t = translatorFor(messages);
  const unread = items.filter((n) => !n.read);

  // Al abrir la página, los avisos quedan leídos (después de mostrarlos).
  if (unread.length) {
    after(async () => {
      const batch = adminDb().batch();
      unread.forEach((n) => batch.update(notificationsCol().doc(n.id), { read: true }));
      await batch.commit();
    });
  }

  return (
    <div className="animate-fade-up space-y-8">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("notify.title")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("notify.text")}</p>
      </div>

      <section aria-labelledby="list-title" className="space-y-3">
        <h2 id="list-title" className="sr-only">{t("notify.title")}</h2>
        {items.length === 0 ? (
          <p className="card p-6 text-center text-ink-soft">{t("notify.empty")}</p>
        ) : (
          <ul className="card divide-y divide-line bg-white" data-testid="notifications">
            {items.map((n) => {
              const { title, body } = renderNotification(messages, locale, n.type, n.params, tz);
              const content = (
                <>
                  <span className="flex items-start justify-between gap-3">
                    <span className="font-semibold">
                      {!n.read && <span className="me-2 inline-block size-2.5 rounded-full bg-stamp align-middle" aria-label={t("notify.new")} />}
                      {title}
                    </span>
                    <span className="shrink-0 text-xs text-ink-soft">{timeAgo(n.createdAt, locale)}</span>
                  </span>
                  {body && <span className="mt-1 block text-ink-soft">{body}</span>}
                </>
              );
              return (
                <li key={n.id} data-testid="notification" className={n.read ? "" : "bg-sun/10"}>
                  {n.path ? (
                    <Link href={`/${locale}${n.path}`} className="block p-4 transition hover:bg-paper/60">{content}</Link>
                  ) : (
                    <div className="p-4">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section aria-labelledby="prefs-title" className="max-w-2xl space-y-3">
        <h2 id="prefs-title" className="font-display text-2xl">{t("notify.prefsTitle")}</h2>
        <PrefsForm m={pickMessages(messages, "notify.", "common.")} prefs={mergePrefs(userDoc.data()?.notifyPrefs)} emailEnabled={emailProvider() !== "off"} />
      </section>
    </div>
  );
}
