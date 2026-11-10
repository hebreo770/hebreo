import "server-only";
import { aiProvider } from "@/modules/ai/llm";
import { paymentsConnected } from "@/modules/billing/provider";
import { emailProvider } from "@/modules/notify/email";

export type CheckLevel = "ok" | "warning" | "missing";

export interface ConfigCheck {
  key: string;
  level: CheckLevel;
}

const has = (...names: string[]) => names.every((n) => !!process.env[n]);

/**
 * Qué está configurado en el sitio. Solo dice si cada cosa está o falta: nunca muestra valores.
 * Con el simulador local casi todo figura como "falta", y está bien: es la lista para publicar.
 */
export function configChecks(): ConfigCheck[] {
  const local = !!process.env.FIRESTORE_EMULATOR_HOST;
  const secret = process.env.APP_SECRET ?? "";
  return [
    { key: "firebase", level: local ? "warning" : has("FIREBASE_PROJECT_ID", "FIREBASE_CLIENT_EMAIL", "FIREBASE_PRIVATE_KEY") ? "ok" : "missing" },
    { key: "secret", level: secret.length >= 16 ? "ok" : local ? "warning" : "missing" },
    { key: "videos", level: (process.env.MEDIA_STORAGE === "r2" && has("R2_ACCOUNT_ID", "R2_BUCKET", "R2_ACCESS_KEY_ID", "R2_SECRET_ACCESS_KEY")) || (process.env.MEDIA_STORAGE === "b2" && has("B2_REGION", "B2_BUCKET", "B2_KEY_ID", "B2_APPLICATION_KEY")) ? "ok" : local ? "warning" : "missing" },
    { key: "email", level: emailProvider() === "resend" && has("RESEND_API_KEY", "EMAIL_FROM") ? "ok" : local ? "warning" : "missing" },
    { key: "appUrl", level: has("APP_URL") || has("RENDER_EXTERNAL_URL") ? "ok" : local ? "warning" : "missing" },
    { key: "cron", level: has("CRON_SECRET") ? "ok" : local ? "warning" : "missing" },
    { key: "contact", level: has("CONTACT_EMAIL") ? "ok" : "warning" },
    { key: "ai", level: aiProvider() === "off" ? "warning" : "ok" },
    { key: "payments", level: paymentsConnected() ? "ok" : "warning" },
  ];
}
