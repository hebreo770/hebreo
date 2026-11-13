import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { logError } from "@/modules/observability/logger";
import { siteUrl } from "@/modules/seo/site";

/**
 * Envío de correos.
 * - resend: con la cuenta de Resend (plan gratis: 3.000 por mes). Necesita un dominio verificado.
 * - outbox: no envía nada; guarda cada correo en .media/outbox para verlo en la computadora.
 * - off: no hace nada.
 * Por defecto: outbox con el simulador, off en el sitio publicado.
 */
type Provider = "resend" | "outbox" | "off";

export function emailProvider(): Provider {
  const value = process.env.EMAIL_PROVIDER;
  if (value === "resend" || value === "outbox" || value === "off") return value;
  return process.env.FIRESTORE_EMULATOR_HOST ? "outbox" : "off";
}

export interface Email {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export async function sendEmail(email: Email): Promise<boolean> {
  const provider = emailProvider();
  try {
    if (provider === "resend") {
      const key = process.env.RESEND_API_KEY;
      const from = process.env.EMAIL_FROM;
      if (!key || !from) throw new Error("Falta RESEND_API_KEY o EMAIL_FROM");
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [email.to], subject: email.subject, html: email.html, text: email.text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!response.ok) throw new Error(`Resend respondió ${response.status}`);
      return true;
    }
    if (provider === "outbox") {
      const dir = path.join(process.cwd(), ".media", "outbox");
      await mkdir(dir, { recursive: true });
      const name = `${new Date().toISOString().replace(/[:.]/g, "-")}-${Math.random().toString(36).slice(2, 7)}.html`;
      await writeFile(path.join(dir, name), `<!-- Para: ${escapeHtml(email.to)} | Asunto: ${escapeHtml(email.subject)} -->\n${email.html}`, "utf8");
      return true;
    }
    return false;
  } catch (error) {
    logError("notify.email", error);
    return false;
  }
}

export function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

/** Correo simple con los colores de la academia; en hebreo, de derecha a izquierda. */
export function emailHtml(input: { locale: string; brand: string; title: string; body: string; cta: string; url: string; footer: string }) {
  const logo = `${siteUrl()}/brand/logo-${input.locale === "he" ? "he" : "es"}.png`;
  const dir = input.locale === "he" ? "rtl" : "ltr";
  const align = dir === "rtl" ? "right" : "left";
  return `<!doctype html>
<html lang="${input.locale}" dir="${dir}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${escapeHtml(input.title)}</title></head>
<body style="margin:0;background:#fbf4e6;font-family:Arial,Helvetica,sans-serif;color:#15233f">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;padding:28px;text-align:${align}">
        <tr><td style="padding-bottom:18px"><img src="${escapeHtml(logo)}" alt="${escapeHtml(input.brand)}" width="200" style="display:block;width:200px;max-width:60%;height:auto;border:0"></td></tr>
        <tr><td style="font-size:20px;font-weight:bold;padding-bottom:8px">${escapeHtml(input.title)}</td></tr>
        <tr><td style="font-size:16px;line-height:1.5;color:#3d4a63;padding-bottom:24px">${escapeHtml(input.body)}</td></tr>
        <tr><td><a href="${escapeHtml(input.url)}" style="display:inline-block;background:#035fe4;color:#ffffff;text-decoration:none;font-weight:bold;padding:12px 20px;border-radius:12px">${escapeHtml(input.cta)}</a></td></tr>
        <tr><td style="font-size:12px;color:#6b7280;padding-top:24px">${escapeHtml(input.footer)}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}
