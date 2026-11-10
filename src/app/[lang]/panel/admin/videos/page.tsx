/* eslint-disable @next/next/no-img-element -- las miniaturas usan direcciones firmadas que vencen */
import { VideoRowActions } from "@/modules/academy/admin/VideoRow";
import { VideoUploader } from "@/modules/academy/admin/VideoUploader";
import { listVideos } from "@/modules/academy/repository";
import { requireRole } from "@/modules/auth/session";
import { getDictionary, translatorFor } from "@/modules/i18n/dictionary";
import { pickMessages } from "@/modules/i18n/format";
import { localeFrom } from "@/modules/i18n/params";
import { signedReadUrl } from "@/modules/media/storage";

function formatBytes(bytes: number) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
  return `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`;
}

export default async function AdminVideosPage({ params }: PageProps<"/[lang]/panel/admin/videos">) {
  const locale = await localeFrom(params);
  await requireRole(locale, ["admin"]);
  const messages = await getDictionary(locale);
  const t = translatorFor(messages);
  const videos = await listVideos();
  const used = videos.filter((v) => v.status === "ready").reduce((sum, v) => sum + v.sizeBytes, 0);
  const thumbs = await Promise.all(videos.map((v) => (v.thumbKey ? signedReadUrl(v.thumbKey) : Promise.resolve(null))));
  const rowMessages = pickMessages(messages, "videos.", "common.", "admin.");

  return (
    <div className="animate-fade-up space-y-6">
      <div>
        <h1 className="font-display text-3xl md:text-4xl">{t("videos.title")}</h1>
        <p className="mt-1 text-lg text-ink-soft">{t("videos.text")}</p>
        <p className="mt-2 text-sm font-semibold">{t("videos.storage", { used: formatBytes(used) })}</p>
      </div>

      <VideoUploader messages={rowMessages} />

      {videos.length === 0 ? (
        <p className="card p-6 text-center text-ink-soft">{t("videos.empty")}</p>
      ) : (
        <ul className="space-y-3">
          {videos.map((video, i) => (
            <li key={video.id} className="card flex flex-col gap-4 bg-white p-4 sm:flex-row" data-testid={`video-${video.title}`}>
              <div className="aspect-video w-full shrink-0 overflow-hidden rounded-xl bg-ink sm:w-48">
                {thumbs[i] && <img src={thumbs[i]!} alt="" className="size-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{video.title}</p>
                <p className="text-sm text-ink-soft">
                  {video.status === "ready"
                    ? `${Math.floor(video.durationSec / 60)}:${String(video.durationSec % 60).padStart(2, "0")} · ${formatBytes(video.sizeBytes)}`
                    : t("videos.incomplete")}
                </p>
                <div className="mt-3"><VideoRowActions videoId={video.id} title={video.title} messages={rowMessages} /></div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
