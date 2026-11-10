import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { AwsClient } from "aws4fetch";
import { appSecret } from "@/modules/security/secret";

/**
 * Dónde se guardan los videos.
 * - r2: Cloudflare R2 (publicación). Gratis hasta 10 GB y sin costo por reproducción.
 * - local: una carpeta de tu PC (.media/), solo para probar sin cuentas.
 * En los dos casos el navegador recibe direcciones firmadas que vencen.
 */
export const READ_TTL_SEC = 15 * 60;
export const UPLOAD_TTL_SEC = 60 * 60;

type Method = "GET" | "PUT";

function mode(): "r2" | "local" {
  const value = process.env.MEDIA_STORAGE ?? "local";
  if (value === "local" && process.env.NODE_ENV === "production" && !process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("En publicación los videos deben guardarse en R2 (MEDIA_STORAGE=r2).");
  }
  return value === "r2" ? "r2" : "local";
}

// ---------- R2 ----------

function r2() {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) {
    throw new Error("Faltan las variables R2_*. Ver .env.example");
  }
  return {
    client: new AwsClient({
      accessKeyId: R2_ACCESS_KEY_ID,
      secretAccessKey: R2_SECRET_ACCESS_KEY,
      service: "s3",
      region: "auto",
    }),
    base: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}`,
  };
}

async function r2Signed(key: string, method: Method, ttl: number): Promise<string> {
  const { client, base } = r2();
  const url = new URL(`${base}/${key}`);
  url.searchParams.set("X-Amz-Expires", String(ttl));
  const signed = await client.sign(new Request(url, { method }), { aws: { signQuery: true } });
  return signed.url;
}

// ---------- Local ----------

function localSecret(): string {
  // Sin una clave propia solo funciona con el simulador (nunca en el sitio publicado).
  return appSecret();
}

export function localSignature(method: Method, key: string, exp: number): string {
  return createHmac("sha256", localSecret()).update(`${method}:${key}:${exp}`).digest("hex");
}

export function verifyLocalSignature(method: Method, key: string, exp: number, signature: string): boolean {
  if (!Number.isFinite(exp) || exp < Date.now() / 1000) return false;
  const expected = Buffer.from(localSignature(method, key, exp));
  const given = Buffer.from(signature);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

function localSigned(key: string, method: Method, ttl: number): string {
  const exp = Math.floor(Date.now() / 1000) + ttl;
  const sig = localSignature(method, key, exp);
  return `/api/media/local/${key}?exp=${exp}&sig=${sig}`;
}

export const LOCAL_MEDIA_DIR = ".media";

// ---------- Interfaz común ----------

export async function signedReadUrl(key: string, ttl = READ_TTL_SEC): Promise<string> {
  return mode() === "r2" ? r2Signed(key, "GET", ttl) : localSigned(key, "GET", ttl);
}

export async function signedUploadUrl(key: string, ttl = UPLOAD_TTL_SEC): Promise<string> {
  return mode() === "r2" ? r2Signed(key, "PUT", ttl) : localSigned(key, "PUT", ttl);
}

/** Tamaño del archivo guardado, o null si no existe. */
export async function storedSize(key: string): Promise<number | null> {
  if (mode() === "r2") {
    const { client, base } = r2();
    const response = await client.fetch(`${base}/${key}`, { method: "HEAD" });
    return response.ok ? Number(response.headers.get("content-length") ?? 0) : null;
  }
  const { stat } = await import("node:fs/promises");
  const { join } = await import("node:path");
  return stat(join(LOCAL_MEDIA_DIR, key)).then((s) => s.size, () => null);
}

export async function removeStored(key: string): Promise<void> {
  if (mode() === "r2") {
    const { client, base } = r2();
    await client.fetch(`${base}/${key}`, { method: "DELETE" });
    return;
  }
  const { rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  await rm(join(LOCAL_MEDIA_DIR, key), { force: true });
}
