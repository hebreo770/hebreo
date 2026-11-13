import Link from "next/link";
import { ConfirmForm } from "@/components/ConfirmForm";
import { AvatarSvg } from "@/modules/game/AvatarSvg";
import { characterPreview, isCharacter } from "@/modules/game/three/assets";
import { BADGES } from "@/modules/game/progression";
import type { Locale } from "@/modules/i18n/config";
import type { Translator } from "@/modules/i18n/dictionary";
import type { Messages } from "@/modules/i18n/format";
import type { Role } from "@/modules/auth/roles";
import { deletePostAction, moderateAction } from "./actions";
import { ReactionButton, ReportButton } from "./forms";
import type { Post, PublicMember } from "./types";

export function MemberAvatar({ member, size = "size-12" }: { member: Pick<PublicMember, "alias" | "avatar"> | undefined; size?: string }) {
  if (member?.avatar && isCharacter(member.avatar.model)) {
    return (
      <span className={`${size} flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-sun/20`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- miniatura fija del personaje */}
        <img src={characterPreview(member.avatar.model)} alt="" width={64} height={64} className="size-[115%] max-w-none" />
      </span>
    );
  }
  if (member?.avatar) {
    return (
      <span className={`${size} flex shrink-0 items-end justify-center overflow-hidden rounded-full bg-paper-deep`}>
        <AvatarSvg avatar={member.avatar} className="size-full translate-y-[8%] scale-125" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={`${size} flex shrink-0 items-center justify-center rounded-full bg-sea font-display text-xl text-paper`}>
      {(member?.alias ?? "?").slice(0, 1).toUpperCase()}
    </span>
  );
}

export function RoleTag({ role, t }: { role: Role; t: Translator }) {
  if (role === "student") return null;
  return <span className="badge bg-sun/30 text-ink">{t(role === "teacher" ? "panel.roleTeacher" : "panel.roleAdmin")}</span>;
}

/** «hace 5 minutos», «ayer»... en el idioma de la persona. */
export function timeAgo(value: string | null, locale: Locale, now = Date.now()): string {
  if (!value) return "";
  const seconds = Math.round((new Date(value).getTime() - now) / 1000);
  const format = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const steps: [Intl.RelativeTimeFormatUnit, number][] = [
    ["second", 60],
    ["minute", 60],
    ["hour", 24],
    ["day", 7],
    ["week", 4.35],
    ["month", 12],
    ["year", Infinity],
  ];
  let amount = seconds;
  for (const [unit, size] of steps) {
    if (Math.abs(amount) < size) return format.format(Math.round(amount), unit);
    amount /= size;
  }
  return "";
}

export function PostCard(props: {
  post: Post;
  author: PublicMember | undefined;
  locale: Locale;
  t: Translator;
  m: Messages;
  viewerUid: string;
  isModerator: boolean;
  reacted: boolean;
  challengeTitle?: string;
  /** En la página de la publicación no hace falta el enlace a los comentarios. */
  standalone?: boolean;
}) {
  const { post, author, locale, t, m } = props;
  const mine = post.authorUid === props.viewerUid;
  const badge = post.badge ? BADGES[post.badge] : null;
  const base = `/${locale}/panel/comunidad`;

  return (
    <article className="card bg-white p-4" data-testid="post">
      <header className="flex items-center gap-3">
        <Link href={`${base}/perfil/${post.authorUid}`} className="flex min-w-0 items-center gap-3">
          <MemberAvatar member={author} />
          <span className="min-w-0">
            <span className="flex flex-wrap items-center gap-2">
              <span className="truncate font-semibold">{author?.alias ?? t("community.someone")}</span>
              {author && <RoleTag role={author.role} t={t} />}
            </span>
            <span className="block text-sm text-ink-soft">
              {author ? `${t("community.levelShort", { level: author.level })} · ` : ""}
              {timeAgo(post.createdAt, locale)}
            </span>
          </span>
        </Link>
      </header>

      {badge && (
        <p className="mt-3 rounded-xl bg-sun/20 p-3 font-semibold" data-testid="post-badge">
          ★ {t("community.sharedBadge", { badge: badge.title[locale] })}
        </p>
      )}
      {props.challengeTitle && (
        <p className="mt-3 text-sm font-semibold text-stamp">
          <Link href={`${base}/desafios/${post.challengeId}`} className="underline underline-offset-4">
            {t("community.answerTo", { title: props.challengeTitle })}
          </Link>
        </p>
      )}
      {post.text && <p dir="auto" className="mt-3 text-lg whitespace-pre-wrap break-words">{post.text}</p>}

      <footer className="mt-4 flex flex-wrap items-center gap-2">
        <ReactionButton m={m} postId={post.id} count={post.reactionCount} reacted={props.reacted} disabled={mine} />
        {!props.standalone && (
          <Link href={`${base}/publicacion/${post.id}`} className="btn btn-ghost btn-small">
            {t("community.commentsCount", { n: post.commentCount })}
          </Link>
        )}
        <span className="ms-auto flex flex-wrap items-center gap-2">
          {mine ? (
            <ConfirmForm
              action={deletePostAction}
              hidden={{ postId: post.id }}
              triggerLabel={t("community.delete")}
              title={t("community.deleteTitle")}
              text={t("community.deleteText")}
              confirmLabel={t("community.delete")}
              cancelLabel={t("common.cancel")}
            />
          ) : (
            <ReportButton m={m} type="post" targetId={post.id} />
          )}
          {props.isModerator && !mine && (
            <ConfirmForm
              action={moderateAction}
              hidden={{ type: "post", targetId: post.id, decision: "hide" }}
              triggerLabel={t("community.hide")}
              title={t("community.hideTitle")}
              text={t("community.hideText")}
              confirmLabel={t("community.hide")}
              cancelLabel={t("common.cancel")}
            />
          )}
        </span>
      </footer>
    </article>
  );
}
