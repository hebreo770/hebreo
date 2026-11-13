"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import { completeVideoUploadAction, createVideoUploadAction } from "../admin-actions";

const TYPES_BY_EXTENSION: Record<string, string> = { mp4: "video/mp4", m4v: "video/mp4", webm: "video/webm", mov: "video/quicktime" };

/** Lee la duración y saca una miniatura del video, sin subir nada todavía. */
function inspect(file: File): Promise<{ duration: number; thumb: Blob | null }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement("video");
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    const cleanup = () => URL.revokeObjectURL(url);
    video.onerror = () => {
      cleanup();
      reject(new Error("unreadable"));
    };
    video.onloadedmetadata = () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) {
        // Algunos WebM no informan la duración hasta recorrerlos.
        video.currentTime = 1e9;
        video.ontimeupdate = () => {
          video.ontimeupdate = null;
          const duration = video.duration;
          video.currentTime = Math.min(1, duration / 3);
        };
      } else {
        video.currentTime = Math.min(1, video.duration / 3);
      }
    };
    video.onseeked = () => {
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = Math.round((640 * (video.videoHeight || 360)) / (video.videoWidth || 640));
      canvas.getContext("2d")?.drawImage(video, 0, 0, canvas.width, canvas.height);
      canvas.toBlob(
        (blob) => {
          cleanup();
          resolve({ duration: video.duration, thumb: blob });
        },
        "image/jpeg",
        0.8,
      );
    };
    video.src = url;
  });
}

function put(url: string, body: Blob, contentType: string, onProgress?: (percent: number) => void) {
  return new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.setRequestHeader("content-type", contentType);
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress?.(Math.round((event.loaded / event.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(String(xhr.status))));
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(body);
  });
}

export function VideoUploader({ messages: m }: { messages: Messages }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [status, setStatus] = useState<{ kind: "idle" | "uploading" | "processing" | "done" | "error"; value?: string | number }>({ kind: "idle" });

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get("file") as File | null;
    if (!file || file.size === 0) return;
    const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
    const contentType = file.type || TYPES_BY_EXTENSION[extension] || "";
    const title = String(data.get("title") || "").trim() || file.name.replace(/\.[^.]+$/, "");

    setStatus({ kind: "processing" });
    let info: { duration: number; thumb: Blob | null };
    try {
      info = await inspect(file);
    } catch {
      return setStatus({ kind: "error", value: "videos.errorDuration" });
    }

    const ticket = await createVideoUploadAction({ title, contentType, sizeBytes: file.size });
    if (!ticket.ok) return setStatus({ kind: "error", value: ticket.error });

    try {
      setStatus({ kind: "uploading", value: 0 });
      await put(ticket.uploadUrl, file, contentType, (percent) => setStatus({ kind: "uploading", value: percent }));
      if (info.thumb) await put(ticket.thumbUploadUrl, info.thumb, "image/jpeg").catch(() => {});
    } catch {
      return setStatus({ kind: "error", value: "videos.errorUpload" });
    }

    setStatus({ kind: "processing" });
    const result = await completeVideoUploadAction({ videoId: ticket.videoId, durationSec: info.duration, hasThumb: !!info.thumb });
    if (result.status !== "ok") return setStatus({ kind: "error", value: result.error });
    formRef.current?.reset();
    setStatus({ kind: "done" });
    router.refresh();
  }

  const busy = status.kind === "uploading" || status.kind === "processing";

  return (
    <form ref={formRef} onSubmit={submit} className="card space-y-4 bg-white p-5" data-testid="video-uploader">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block">
          <span className="field-label">{m["videos.videoTitle"]}</span>
          <input name="title" maxLength={120} className="field-input" />
        </label>
        <label className="block">
          <span className="field-label">{m["videos.file"]}</span>
          <input name="file" type="file" required accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov,.m4v" className="field-input py-2.5 text-sm" />
        </label>
      </div>
      {status.kind === "uploading" && (
        <div>
          <div className="h-2.5 overflow-hidden rounded-full bg-paper-deep"><div className="h-full bg-sea transition-all" style={{ width: `${status.value}%` }} /></div>
          <p className="mt-1 text-sm font-semibold">{formatMessage(m["videos.uploading"], { percent: Number(status.value) })}</p>
        </div>
      )}
      {status.kind === "processing" && <p role="status" className="font-semibold text-ink-soft">{m["videos.processing"]}</p>}
      {status.kind === "done" && <p role="status" className="rounded-lg bg-sea/10 p-3 font-medium text-sea-deep">{m["videos.done"]}</p>}
      {status.kind === "error" && <p role="alert" className="rounded-lg bg-danger/10 p-3 font-medium text-danger-deep">{m[String(status.value)] ?? m["common.error"]}</p>}
      <button type="submit" disabled={busy} className="btn btn-primary">{m["videos.upload"]}</button>
    </form>
  );
}
