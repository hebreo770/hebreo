import "server-only";
import { requireUser } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";
import { getMember } from "./repository";

/**
 * Lo que necesita cada página de la comunidad. Devuelve null si la persona todavía no se sumó:
 * en ese caso el diseño ya muestra el formulario para sumarse y la página no dibuja nada.
 */
export async function communityPage(params: Promise<{ lang: string }>) {
  const locale = await localeFrom(params);
  const user = await requireUser(locale);
  const [member, messages] = await Promise.all([getMember(user.uid), getDictionary(locale)]);
  if (!member) return null;
  return {
    locale,
    user,
    member,
    messages,
    t: translatorFor(messages),
    m: pickMessages(messages, "community.", "common."),
    isModerator: user.role === "teacher" || user.role === "admin",
    base: `/${locale}/panel/comunidad`,
  };
}
