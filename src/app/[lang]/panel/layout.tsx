import { Logo } from "@/components/brand";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { PanelNav, type PanelLink } from "@/components/PanelNav";
import { panelPath, type Role } from "@/modules/auth/roles";
import { requireUser } from "@/modules/auth/session";
import { countSoonForTeacher } from "@/modules/calls/repository";
import { countOpenReports, getMember, inboxCounts } from "@/modules/community/repository";
import { getTranslator } from "@/modules/i18n/dictionary";
import type { MessageKey } from "@/modules/i18n/messages";
import { localeFrom } from "@/modules/i18n/params";
import { logoutAction } from "@/modules/users/actions";

const ROLE_LABEL: Record<Role, MessageKey> = {
  student: "panel.roleStudent",
  teacher: "panel.roleTeacher",
  admin: "panel.roleAdmin",
};

export default async function PanelLayout({ children, params }: LayoutProps<"/[lang]/panel">) {
  const locale = await localeFrom(params);
  const user = await requireUser(locale);
  const t = await getTranslator(locale);
  const moderator = user.role === "teacher" || user.role === "admin";
  const member = await getMember(user.uid);
  const [inbox, reports, soonCalls] = await Promise.all([
    member ? inboxCounts(user.uid).catch(() => null) : null,
    moderator ? countOpenReports().catch(() => 0) : 0,
    moderator ? countSoonForTeacher(user.uid).catch(() => 0) : 0,
  ]);

  const links: PanelLink[] = [
    { href: panelPath(locale, user.role), label: t("panel.navHome"), icon: "home", exact: true },
    ...(user.role === "student"
      ? ([
          { href: `/${locale}/panel/curso`, label: t("panel.navLearn"), icon: "book" },
          { href: `/${locale}/panel/juego`, label: t("panel.navCity"), icon: "map" },
          { href: `/${locale}/panel/llamadas`, label: t("panel.navCalls"), icon: "calendar" },
        ] satisfies PanelLink[])
      : []),
    ...(moderator
      ? ([{ href: `/${locale}/panel/profesor/agenda`, label: t("panel.navAgenda"), icon: "calendar", count: soonCalls }] satisfies PanelLink[])
      : []),
    ...(user.role === "admin"
      ? ([
          { href: `/${locale}/panel/admin/usuarios`, label: t("panel.navUsers"), icon: "users" },
          { href: `/${locale}/panel/admin/cursos`, label: t("panel.navCourses"), icon: "book" },
          { href: `/${locale}/panel/admin/videos`, label: t("panel.navVideos"), icon: "video" },
          { href: `/${locale}/panel/admin/traducciones`, label: t("panel.navTranslations"), icon: "translations" },
        ] satisfies PanelLink[])
      : []),
    {
      href: `/${locale}/panel/comunidad`,
      label: t("panel.navCommunity"),
      icon: "chat",
      count: inbox ? inbox.requests + inbox.unread : 0,
    },
    ...(moderator
      ? ([{ href: `/${locale}/panel/moderacion`, label: t("panel.navModeration"), icon: "shield", count: reports }] satisfies PanelLink[])
      : []),
    { href: `/${locale}/panel/perfil`, label: t("panel.navProfile"), icon: "profile" },
  ];

  const logout = (
    <form action={logoutAction}>
      <button type="submit" className="btn btn-ghost btn-small">{t("auth.logout")}</button>
    </form>
  );

  return (
    <div className="flex flex-1">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-e border-line bg-white/50 p-4 md:flex">
        <Logo locale={locale} name={t("brand.name")} />
        <nav className="mt-8 flex-1"><PanelNav links={links} variant="side" /></nav>
        <div className="space-y-3 border-t border-line pt-4">
          <div>
            <p className="truncate font-semibold">{user.displayName}</p>
            <p className="text-sm text-ink-soft">{t(ROLE_LABEL[user.role])}</p>
          </div>
          <LanguageSwitcher locale={locale} label={t("common.language")} />
          {logout}
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 items-center justify-between gap-2 border-b border-line px-4 md:hidden">
          <Logo locale={locale} name={t("brand.name")} />
          <div className="flex items-center gap-2">
            <LanguageSwitcher locale={locale} label={t("common.language")} />
            {logout}
          </div>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 p-4 pb-24 md:p-8">{children}</main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-paper/95 backdrop-blur md:hidden">
        <PanelNav links={links} variant="bottom" />
      </nav>
    </div>
  );
}
