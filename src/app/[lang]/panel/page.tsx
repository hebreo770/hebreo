import { redirect } from "next/navigation";
import { panelPath } from "@/modules/auth/roles";
import { requireUser } from "@/modules/auth/session";
import { localeFrom } from "@/modules/i18n/params";

export default async function PanelIndex({ params }: PageProps<"/[lang]/panel">) {
  const locale = await localeFrom(params);
  const user = await requireUser(locale);
  redirect(panelPath(locale, user.role));
}
