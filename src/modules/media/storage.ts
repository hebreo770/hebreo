import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { AwsClient } from "aws4fetch";
import { appSecret } from "@/modules/security/secret";

/**
 * Dónde se guardan los videos.
 * - b2: Backblaze B2 (publicación). Gratis hasta 10 GB, sin tarjeta; ver es gratis hasta 3 veces lo guardado por mes.
 * - r2: Cloudflare R2 (publicación). Gratis hasta 10 GB y sin costo por reproducción.
 * - local: una carpeta de tu PC (.media/), solo para probar sin cuentas.
 * En todos los casos el depósito es privado y el navegador recibe direcciones firmadas que vencen.
 */
export const READ_TTL_SEC = 15 * 60;
export const UPLOAD_TTL_SEC = 60 * 60;

type Method = "GET" | "PUT";
type Mode = "b2" | "r2" | "local";

function mode(): Mode {
  const value = process.env.MEDIA_STORAGE ?? "local";
  if (value === "b2" || value === "r2") return value;
  if (process.env.NODE_ENV === "production" && !process.env.FIRESTORE_EMULATOR_HOST) {
    throw new Error("En publicación los videos deben guardarse en B2 o R2 (MEDIA_STORAGE=b2 o r2).");
  }
  return "local";
}

// ---------- Depósito compatible con S3 (B2 o R2) ----------

function remote(kind: "b2" | "r2") {
  if (kind === "b2") {
    const { B2_REGION, B2_BUCKET, B2_KEY_ID, B2_APPLICATION_KEY } = process.env;
    if (!B2_REGION || !B2_BUCKET || !B2_KEY_ID || !B2_APPLICATION_KEY) throw new Error("Faltan las variables B2_*. Ver .env.example");
    return {
      client: new AwsClient({ accessKeyId: B2_KEY_ID, secretAccessKey: B2_APPLICATION_KEY, service: "s3", region: B2_REGION }),
      base: `https://s3.${B2_REGION}.backblazeb2.com/${B2_BUCKET}`,
    };
  }
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET) throw new Error("Faltan las variables R2_*. Ver .env.example");
  return {
    client: new AwsClient({ accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY, service: "s3", region: "auto" }),
    base: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com/${R2_BUCKET}`,
  };
}

async function remoteSigned(kind: "b2" | "r2", key: string, method: Method, ttl: number): Promise<string> {
  const { client, base } = remote(kind);
  const url = new URL(`${base}/${key}`);
  url.searchParams.set("X-Amz-Expires", String(ttl));
  const signed = await client.sign(new Request(url, { method }), { aws: { signQuery: true } });
  return signed.url;
}

/**
 * B2: la pantalla web de Backblaze solo permite reglas CORS de lectura. Para que el
 * administrador suba videos directo desde el navegador, el servidor instala (una vez por
 * arranque) la regla que permite leer y subir solo desde la dirección de la academia.
 * Usa la clave del sitio, que tiene permiso writeBuckets únicamente sobre su depósito.
 */
let corsReady: Promise<void> | null = null;

/** Backblaze informa el depósito de la clave de distintas formas según la versión de su API. */
type B2Allowed = { bucketId?: string | null; bucketName?: string | null; buckets?: { id: string; name: string | null }[] | null };

export function findBucketId(allowed: B2Allowed | undefined | null, name: string): string | null {
  if (!allowed) return null;
  if (allowed.bucketId && allowed.bucketName === name) return allowed.bucketId;
  return allowed.buckets?.find((b) => b.name === name)?.id ?? null;
}

async function lookupBucketId(apiUrl: string, token: string, accountId: string, name: string): Promise<string | null> {
  const response = await fetch(`${apiUrl}/b2api/v3/b2_list_buckets`, {
    method: "POST",
    headers: { authorization: token, "content-type": "application/json" },
    body: JSON.stringify({ accountId, bucketName: name }),
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { buckets?: { bucketId: string; bucketName: string }[] };
  return data.buckets?.find((b) => b.bucketName === name)?.bucketId ?? null;
}

function ensureB2Cors(): Promise<void> {
  corsReady ??= installB2Cors().catch((error) => {
    corsReady = null;
    throw error;
  });
  return corsReady;
}

async function installB2Cors(): Promise<void> {
  const { B2_KEY_ID, B2_APPLICATION_KEY, B2_BUCKET } = process.env;
  if (!B2_KEY_ID || !B2_APPLICATION_KEY || !B2_BUCKET) throw new Error("Faltan las variables B2_*. Ver .env.example");
  const basic = Buffer.from(`${B2_KEY_ID}:${B2_APPLICATION_KEY}`).toString("base64");
  const authResponse = await fetch("https://api.backblazeb2.com/b2api/v3/b2_authorize_account", { headers: { authorization: `Basic ${basic}` } });
  if (!authResponse.ok) throw new Error(`B2: no se pudo autorizar la clave (${authResponse.status})`);
  const auth = (await authResponse.json()) as {
    accountId: string;
    authorizationToken: string;
    apiInfo: { storageApi: B2Allowed & { apiUrl: string; allowed?: B2Allowed } };
  };
  const storage = auth.apiInfo.storageApi;
  const bucketId = findBucketId(storage, B2_BUCKET) ?? findBucketId(storage.allowed, B2_BUCKET) ?? (await lookupBucketId(storage.apiUrl, auth.authorizationToken, auth.accountId, B2_BUCKET));
  if (!bucketId) throw new Error("B2: la clave no tiene acceso al depósito B2_BUCKET");
  const bucket = { id: bucketId };
  const origins = [...new Set([process.env.APP_URL, process.env.RENDER_EXTERNAL_URL].filter((u): u is string => !!u).map((u) => new URL(u).origin))];
  if (origins.length === 0) throw new Error("B2: falta APP_URL para saber desde qué dirección se suben videos");
  const update = await fetch(`${auth.apiInfo.storageApi.apiUrl}/b2api/v3/b2_update_bucket`, {
    method: "POST",
    headers: { authorization: auth.authorizationToken, "content-type": "application/json" },
    body: JSON.stringify({
      accountId: auth.accountId,
      bucketId: bucket.id,
      corsRules: [
        {
          corsRuleName: "academia",
          allowedOrigins: origins,
          allowedOperations: ["s3_get", "s3_head", "s3_put"],
          allowedHeaders: ["content-type", "range"],
          exposeHeaders: ["etag", "content-length", "content-range", "accept-ranges"],
          maxAgeSeconds: 3600,
        },
      ],
    }),
  });
  if (!update.ok) throw new Error(`B2: no se pudo guardar la regla CORS (${update.status})`);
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
  const kind = mode();
  return kind === "local" ? localSigned(key, "GET", ttl) : remoteSigned(kind, key, "GET", ttl);
}

export async function signedUploadUrl(key: string, ttl = UPLOAD_TTL_SEC): Promise<string> {
  const kind = mode();
  if (kind === "b2") await ensureB2Cors();
  return kind === "local" ? localSigned(key, "PUT", ttl) : remoteSigned(kind, key, "PUT", ttl);
}

/** Tamaño del archivo guardado, o null si no existe. */
export async function storedSize(key: string): Promise<number | null> {
  const kind = mode();
  if (kind !== "local") {
    const { client, base } = remote(kind);
    const response = await client.fetch(`${base}/${key}`, { method: "HEAD" });
    return response.ok ? Number(response.headers.get("content-length") ?? 0) : null;
  }
  const { stat } = await import("node:fs/promises");
  const { join } = await import("node:path");
  return stat(join(LOCAL_MEDIA_DIR, key)).then((s) => s.size, () => null);
}

export async function removeStored(key: string): Promise<void> {
  const kind = mode();
  if (kind !== "local") {
    const { client, base } = remote(kind);
    await client.fetch(`${base}/${key}`, { method: "DELETE" });
    return;
  }
  const { rm } = await import("node:fs/promises");
  const { join } = await import("node:path");
  await rm(join(LOCAL_MEDIA_DIR, key), { force: true });
}
