import "server-only";
import { adminAuth } from "@/modules/firebase/admin";
import { getDictionary } from "@/modules/i18n/dictionary";
import { emailHtml, sendEmail } from "@/modules/notify/email";
import { logError } from "@/modules/observability/logger";
import { siteUrl } from "@/modules/seo/site";
import { getUser } from "./repository";

/** Manda el enlace para verificar el correo, con el diseño de la academia y en el idioma de la persona. */
export async function sendVerificationEmail(uid: string): Promise<boolean> {
  try {
    const user = await getUser(uid);
    if (!user || user.emailVerified) return false;
    const link = await adminAuth().generateEmailVerificationLink(user.email, { url: `${siteUrl()}/${user.locale}/panel/perfil` });
    const m = await getDictionary(user.locale);
    const title = m["verify.subject"];
    const body = m["verify.body"];
    return await sendEmail({
      to: user.email,
      subject: title,
      html: emailHtml({ locale: user.locale, brand: m["brand.name"], title, body, cta: m["verify.cta"], url: link, footer: m["verify.footer"] }),
      text: `${title}\n\n${body}\n\n${link}`,
    });
  } catch (error) {
    logError("users.verification", error);
    return false;
  }
}
