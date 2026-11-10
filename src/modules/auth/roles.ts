import { hasLocale, type Locale } from "@/modules/i18n/config";

export const ROLES = ["student", "teacher", "admin"] as const;
export type Role = (typeof ROLES)[number];

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

const PANEL_BY_ROLE: Record<Role, string> = {
  student: "alumno",
  teacher: "profesor",
  admin: "admin",
};

export function panelPath(locale: Locale, role: Role): string {
  return `/${locale}/panel/${PANEL_BY_ROLE[role]}`;
}

/**
 * Valida el destino después de ingresar. Solo acepta rutas internas del panel,
 * para que nadie pueda armar un enlace que lleve al alumno a otro sitio.
 */
export function safeNextPath(next: unknown): string | null {
  if (typeof next !== "string") return null;
  const match = /^\/([a-z]{2})\/panel(\/[a-z0-9-]+)*$/.exec(next);
  return match && hasLocale(match[1]) ? next : null;
}
