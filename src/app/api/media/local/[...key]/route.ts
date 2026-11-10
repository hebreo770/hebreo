import { createReadStream, createWriteStream } from "node:fs";
import { mkdir, stat } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { NextResponse, type NextRequest } from "next/server";
import { LOCAL_MEDIA_DIR, verifyLocalSignature } from "@/modules/media/storage";

// Imita a R2 en tu PC: solo responde a direcciones firmadas y vigentes.
// En publicación no se usa (MEDIA_STORAGE=b2 o r2): solo responde con el simulador local.

const enabled = () => (process.env.MEDIA_STORAGE ?? "local") === "local" && !!process.env.FIRESTORE_EMULATOR_HOST;

function resolveKey(parts: string[]): string | null {
  const key = parts.join("/");
  const path = normalize(join(LOCAL_MEDIA_DIR, key));
  return path.startsWith(normalize(LOCAL_MEDIA_DIR) + sep) ? key : null;
}

function checkSignature(request: NextRequest, method: "GET" | "PUT", key: string) {
  const exp = Number(request.nextUrl.searchParams.get("exp"));
  const sig = request.nextUrl.searchParams.get("sig") ?? "";
  return verifyLocalSignature(method, key, exp, sig);
}

const CONTENT_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  jpg: "image/jpeg",
};

export async function GET(request: NextRequest, { params }: RouteContext<"/api/media/local/[...key]">) {
  if (!enabled()) return new NextResponse(null, { status: 404 });
  const key = resolveKey((await params).key);
  if (!key || !checkSignature(request, "GET", key)) return new NextResponse(null, { status: 403 });

  const path = join(LOCAL_MEDIA_DIR, key);
  const info = await stat(path).catch(() => null);
  if (!info) return new NextResponse(null, { status: 404 });

  const headers = new Headers({
    "content-type": CONTENT_TYPES[key.split(".").pop() ?? ""] ?? "application/octet-stream",
    "accept-ranges": "bytes",
    "cache-control": "private, no-store",
  });

  const range = /bytes=(\d*)-(\d*)/.exec(request.headers.get("range") ?? "");
  if (range) {
    const start = range[1] ? Number(range[1]) : 0;
    const end = range[2] ? Math.min(Number(range[2]), info.size - 1) : info.size - 1;
    if (start > end || start >= info.size) return new NextResponse(null, { status: 416 });
    headers.set("content-range", `bytes ${start}-${end}/${info.size}`);
    headers.set("content-length", String(end - start + 1));
    const stream = Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream;
    return new NextResponse(stream, { status: 206, headers });
  }
  headers.set("content-length", String(info.size));
  return new NextResponse(Readable.toWeb(createReadStream(path)) as ReadableStream, { status: 200, headers });
}

export async function PUT(request: NextRequest, { params }: RouteContext<"/api/media/local/[...key]">) {
  if (!enabled()) return new NextResponse(null, { status: 404 });
  const key = resolveKey((await params).key);
  if (!key || !checkSignature(request, "PUT", key)) return new NextResponse(null, { status: 403 });
  if (!request.body) return new NextResponse(null, { status: 400 });

  const path = join(LOCAL_MEDIA_DIR, key);
  await mkdir(dirname(path), { recursive: true });
  await pipeline(Readable.fromWeb(request.body as import("node:stream/web").ReadableStream), createWriteStream(path));
  return new NextResponse(null, { status: 200 });
}
