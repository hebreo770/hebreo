import { UserActions } from "@/modules/admin/UserActions";
import { isRole, ROLES, type Role } from "@/modules/auth/roles";
import { requireRole } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import type { MessageKey } from "@/modules/i18n/messages";
import { localeFrom } from "@/modules/i18n/params";
import { listUsers } from "@/modules/users/repository";

const ROLE_LABEL: Record<Role, MessageKey> = {
  student: "panel.roleStudent",
  teacher: "panel.roleTeacher",
  admin: "panel.roleAdmin",
};

export default async function UsersPage({ params, searchParams }: PageProps<"/[lang]/panel/admin/usuarios">) {
  const locale = await localeFrom(params);
  const admin = await requireRole(locale, ["admin"]);
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);

  const query = await searchParams;
  const search = typeof query.q === "string" ? query.q.slice(0, 100) : "";
  const role = isRole(query.role) ? query.role : undefined;
  const users = await listUsers({ search, role });
  const actionMessages = pickMessages(messages, "users.", "common.", "panel.role");

  return (
    <div className="animate-fade-up">
      <h1 className="font-display text-3xl md:text-4xl">{t("users.title")}</h1>
      <p className="mt-1 text-lg text-ink-soft">{t("users.text")}</p>

      <form className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="q" className="field-label">{t("users.searchLabel")}</label>
          <input id="q" name="q" type="search" defaultValue={search} className="field-input" />
        </div>
        <div>
          <label htmlFor="role" className="field-label">{t("users.filterRole")}</label>
          <select id="role" name="role" defaultValue={role ?? ""} className="field-input">
            <option value="">{t("users.filterAll")}</option>
            {ROLES.map((option) => (
              <option key={option} value={option}>{t(ROLE_LABEL[option])}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn btn-primary">{t("common.search")}</button>
      </form>

      {users.length === 0 ? (
        <p className="card mt-4 p-6 text-center text-ink-soft">{t("users.empty")}</p>
      ) : (
        <ul className="card mt-4 divide-y divide-line">
          {users.map((user) => (
            <li key={user.uid} data-testid={`user-${user.email}`} className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <p className="flex flex-wrap items-center gap-2 font-semibold">
                  {user.displayName}
                  <span className="badge">{t(ROLE_LABEL[user.role])}</span>
                  {user.status === "blocked" && <span className="badge border-danger text-danger-deep">{t("users.statusBlocked")}</span>}
                </p>
                <p className="truncate text-sm text-ink-soft" dir="ltr">{user.email}</p>
              </div>
              {user.uid === admin.uid ? (
                <span className="badge self-start lg:self-center">{t("users.you")}</span>
              ) : (
                <UserActions
                  // La clave reinicia el formulario cuando cambia el rol o el estado.
                  key={`${user.uid}-${user.role}-${user.status}`}
                  uid={user.uid}
                  name={user.displayName}
                  role={user.role}
                  blocked={user.status === "blocked"}
                  messages={actionMessages}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
