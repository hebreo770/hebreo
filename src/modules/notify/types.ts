/** Tipos de aviso y a qué grupo pertenecen. Cada persona elige qué grupos recibe y por dónde. */

export const CATEGORIES = ["calls", "learning", "achievements", "community", "account"] as const;
export type Category = (typeof CATEGORIES)[number];

export const NOTIFICATION_TYPES = {
  call_booked: "calls",
  call_cancelled: "calls",
  call_rescheduled: "calls",
  call_reminder: "calls",
  assignment_new: "learning",
  week_unlocked: "learning",
  practice_reminder: "learning",
  badge_earned: "achievements",
  certificate_ready: "achievements",
  certificate_issued: "achievements",
  request_received: "community",
  request_accepted: "community",
  plan_activated: "account",
  plan_expiring: "account",
  plan_expired: "account",
  plan_request: "account",
  code_redeemed: "account",
  plan_rejected: "account",
} as const satisfies Record<string, Category>;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;

export const isNotificationType = (value: unknown): value is NotificationType => typeof value === "string" && value in NOTIFICATION_TYPES;

export type Channel = "inApp" | "email";
export type Prefs = Record<Category, Record<Channel, boolean>>;

/** Por defecto: todo en el sitio; por correo solo lo importante (llamadas, comunidad y plan). */
export const DEFAULT_PREFS: Prefs = {
  calls: { inApp: true, email: true },
  learning: { inApp: true, email: false },
  achievements: { inApp: true, email: false },
  community: { inApp: true, email: true },
  account: { inApp: true, email: true },
};

export function mergePrefs(raw: unknown): Prefs {
  const result = structuredClone(DEFAULT_PREFS);
  if (!raw || typeof raw !== "object") return result;
  for (const category of CATEGORIES) {
    const value = (raw as Record<string, unknown>)[category];
    if (!value || typeof value !== "object") continue;
    for (const channel of ["inApp", "email"] as const) {
      const flag = (value as Record<string, unknown>)[channel];
      if (typeof flag === "boolean") result[category][channel] = flag;
    }
  }
  return result;
}

/** ¿Hay que mandar este aviso por este canal? */
export function wants(prefs: Prefs, type: NotificationType, channel: Channel): boolean {
  return prefs[NOTIFICATION_TYPES[type]][channel];
}

export type NotificationParams = Record<string, string | number>;

export interface AppNotification {
  id: string;
  type: NotificationType;
  params: NotificationParams;
  /** Ruta dentro del sitio, sin el idioma (por ejemplo /panel/llamadas). */
  path: string | null;
  read: boolean;
  createdAt: string | null;
}
