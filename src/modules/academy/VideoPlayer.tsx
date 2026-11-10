"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { formatMessage, type Messages } from "@/modules/i18n/format";
import { recordWatch, startPlayback } from "./student-actions";

const BEAT_MS = 15_000;
const MAX_RETRIES = 3;

/**
 * Reproductor de la lección. Pide al servidor una dirección temporal del video,
 * avisa cada 15 segundos cuánto se miró y recupera la dirección si vence.
 */
export function VideoPlayer({ lessonId, messages: m }: { lessonId: string; messages: Messages }) {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement>(null);
  const played = useRef(0);
  const lastTime = useRef(0);
  const resumeAt = useRef(0);
  const retries = useRef(0);
  const doneRef = useRef(false);

  const [src, setSrc] = useState<string | null>(null);
  const [poster, setPoster] = useState<string | undefined>();
  const [error, setError] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [watched, setWatched] = useState(0);
  const [done, setDone] = useState(false);

  const latest = useRef(0);

  const load = useCallback(
    async (keepPosition: boolean) => {
      // Solo se aplica la respuesta del pedido más reciente.
      const request = ++latest.current;
      const result = await startPlayback(lessonId);
      if (request !== latest.current) return;
      if (!result.ok) {
        setError(result.error);
        return;
      }
      resumeAt.current = keepPosition ? (videoRef.current?.currentTime ?? 0) : result.positionSec;
      doneRef.current = result.videoDone;
      setDone(result.videoDone);
      setDuration(result.durationSec);
      setWatched(result.watchedSec);
      setPoster(result.posterUrl ?? undefined);
      setSrc(result.url);
    },
    [lessonId],
  );

  const flush = useCallback(async () => {
    const video = videoRef.current;
    if (!video || played.current < 0.5) return;
    const playedSec = played.current;
    played.current = 0;
    const result = await recordWatch({ lessonId, positionSec: video.currentTime, playedSec });
    if ("ok" in result) return;
    setWatched(result.watchedSec);
    if (result.videoDone && !doneRef.current) {
      doneRef.current = true;
      setDone(true);
      router.refresh(); // habilita la evaluación
    }
  }, [lessonId, router]);

  useEffect(() => {
    // Pedir la dirección del video al servidor es sincronizar con un sistema externo.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(false);
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (videoRef.current && !videoRef.current.paused) void flush();
    }, BEAT_MS);
    const onHide = () => document.visibilityState === "hidden" && void flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [flush]);

  if (error) {
    const key = error === "lesson.videoMissing" ? "lesson.videoMissing" : error === "lesson.locked" ? "lesson.locked" : "lesson.videoError";
    return (
      <div className="flex aspect-video items-center justify-center rounded-2xl border-2 border-dashed border-line bg-paper-deep/50 p-6 text-center text-ink-soft">
        {m[key]}
      </div>
    );
  }

  const percent = duration > 0 ? Math.min(100, Math.round((watched / duration) * 100)) : 0;

  return (
    <div>
      <div className="overflow-hidden rounded-2xl bg-ink">
        {src ? (
          <video
            ref={videoRef}
            src={src}
            poster={poster}
            controls
            playsInline
            preload="metadata"
            controlsList="nodownload noplaybackrate noremoteplayback"
            disablePictureInPicture
            onContextMenu={(event) => event.preventDefault()}
            onLoadedMetadata={(event) => {
              const video = event.currentTarget;
              if (resumeAt.current > 0 && resumeAt.current < video.duration - 2) video.currentTime = resumeAt.current;
              lastTime.current = video.currentTime;
            }}
            onTimeUpdate={(event) => {
              const now = event.currentTarget.currentTime;
              const delta = now - lastTime.current;
              // Solo cuenta lo reproducido: saltar hacia adelante no suma.
              if (delta > 0 && delta < 1.5) played.current += delta;
              lastTime.current = now;
            }}
            onSeeked={(event) => (lastTime.current = event.currentTarget.currentTime)}
            onPause={() => void flush()}
            onEnded={() => void flush()}
            onError={() => {
              // La dirección temporal venció: se pide otra y se sigue desde el mismo punto.
              if (retries.current < MAX_RETRIES) {
                retries.current += 1;
                void load(true);
              } else setError("lesson.videoError");
            }}
            className="aspect-video w-full"
            data-testid="lesson-video"
          />
        ) : (
          <div className="aspect-video w-full animate-pulse bg-ink/80" />
        )}
      </div>
      <div className="mt-2 flex items-center gap-3 text-sm">
        <div className="h-2 flex-1 overflow-hidden rounded-full bg-paper-deep" aria-hidden="true">
          <div className="h-full rounded-full bg-sea transition-all" style={{ width: `${percent}%` }} />
        </div>
        <span className="font-semibold text-ink-soft" data-testid="watch-status">
          {done ? m["lesson.videoDone"] : formatMessage(m["lesson.watchProgress"], { percent })}
        </span>
      </div>
    </div>
  );
}
