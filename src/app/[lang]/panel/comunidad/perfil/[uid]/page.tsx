import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmForm } from "@/components/ConfirmForm";
import { blockUserAction, cancelRequestAction, respondRequestAction, unblockUserAction } from "@/modules/community/actions";
import { communityPage } from "@/modules/community/context";
import { ReportButton, RequestForm } from "@/modules/community/forms";
import { getConversation, getMember, getRequest, listPostsBy, myReactions, publicMembers, requestId } from "@/modules/community/repository";
import { isMuted, pairId } from "@/modules/community/rules";
import { MemberAvatar, PostCard, RoleTag } from "@/modules/community/ui";
import { BADGES } from "@/modules/game/progression";

export default async function MemberPage({ params }: PageProps<"/[lang]/panel/comunidad/perfil/[uid]">) {
  const ctx = await communityPage(params);
  if (!ctx) return null;
  const { locale, user, member, t, m, base } = ctx;
  const { uid } = await params;
  if (!uid || uid.includes("/")) notFound();

  const other = await getMember(uid);
  if (!other) notFound();
  const self = uid === user.uid;
  // Si la otra persona me bloqueó, para mí no existe.
  if (!self && other.blocked.includes(user.uid)) notFound();
  const iBlocked = member.blocked.includes(uid);

  if (iBlocked) {
    return (
      <div className="card max-w-xl bg-white p-6">
        <h2 className="font-display text-2xl">{other.alias}</h2>
        <p className="mt-1 text-ink-soft">{t("community.youBlocked")}</p>
        <form action={unblockUserAction} className="mt-4">
          <input type="hidden" name="uid" value={uid} />
          <button type="submit" className="btn btn-ghost">{t("community.unblock")}</button>
        </form>
      </div>
    );
  }

  const [profiles, posts, conversation, sent, received] = await Promise.all([
    publicMembers([uid]),
    listPostsBy(uid),
    self ? null : getConversation(pairId(user.uid, uid)),
    self ? null : getRequest(user.uid, uid),
    self ? null : getRequest(uid, user.uid),
  ]);
  const profile = profiles.get(uid)!;
  const reacted = await myReactions(posts.map((p) => p.id), user.uid);
  const badges = profile.badges.filter((b) => BADGES[b]);

  return (
    <div className="max-w-2xl space-y-6">
      <section className="card bg-white p-5" data-testid="member-profile">
        <div className="flex flex-wrap items-center gap-4">
          <MemberAvatar member={profile} size="size-24" />
          <div className="min-w-0 flex-1">
            <h2 className="flex flex-wrap items-center gap-2 font-display text-3xl">
              {other.alias} <RoleTag role={other.role} t={t} />
            </h2>
            <p className="text-ink-soft">{t("community.levelShort", { level: profile.level })}</p>
          </div>
        </div>
        {other.bio && <p dir="auto" className="mt-4 text-lg">{other.bio}</p>}
        {badges.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2" aria-label={t("community.badges")}>
            {badges.map((b) => (
              <li key={b} className="badge bg-sun/30 text-ink">★ {BADGES[b].title[locale]}</li>
            ))}
          </ul>
        )}

        <div className="mt-5 border-t border-line pt-4">
          {self ? (
            <Link href={`${base}/ajustes`} className="btn btn-ghost">{t("community.editMine")}</Link>
          ) : conversation ? (
            <Link href={`${base}/mensajes/${conversation.id}`} className="btn btn-primary">{t("community.openChat")}</Link>
          ) : received?.status === "pending" ? (
            <div className="space-y-2">
              <p>{t("community.theyInvitedYou", { alias: other.alias })}</p>
              {received.message && <p dir="auto" className="text-ink-soft">«{received.message}»</p>}
              <div className="flex gap-2">
                <form action={respondRequestAction}>
                  <input type="hidden" name="requestId" value={requestId(uid, user.uid)} />
                  <input type="hidden" name="answer" value="accept" />
                  <button type="submit" className="btn btn-primary btn-small">{t("community.accept")}</button>
                </form>
                <form action={respondRequestAction}>
                  <input type="hidden" name="requestId" value={requestId(uid, user.uid)} />
                  <input type="hidden" name="answer" value="decline" />
                  <button type="submit" className="btn btn-ghost btn-small">{t("community.decline")}</button>
                </form>
              </div>
            </div>
          ) : sent?.status === "pending" ? (
            <div className="flex flex-wrap items-center gap-3">
              <p className="font-medium text-sea-deep" data-testid="request-pending">{t("community.requestPending")}</p>
              <form action={cancelRequestAction}>
                <input type="hidden" name="to" value={uid} />
                <button type="submit" className="btn btn-ghost btn-small">{t("community.cancelRequest")}</button>
              </form>
            </div>
          ) : !other.acceptsRequests ? (
            <p className="text-ink-soft">{t("community.noRequestsText")}</p>
          ) : isMuted(member) ? null : (
            <RequestForm m={m} to={uid} alias={other.alias} />
          )}
        </div>

        {!self && (
          <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-4">
            <ConfirmForm
              action={blockUserAction}
              hidden={{ uid }}
              triggerLabel={t("community.block")}
              title={t("community.blockTitle", { alias: other.alias })}
              text={t("community.blockText")}
              confirmLabel={t("community.block")}
              cancelLabel={t("common.cancel")}
            />
            <ReportButton m={m} type="user" targetId={uid} label={t("community.reportUser")} />
          </div>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-2xl">{t("community.recentPosts")}</h2>
        {posts.length === 0 && <p className="text-ink-soft">{t("community.noPosts")}</p>}
        {posts.map((post) => (
          <PostCard key={post.id} post={post} author={profile} locale={locale} t={t} m={m} viewerUid={user.uid} isModerator={ctx.isModerator} reacted={reacted.has(post.id)} />
        ))}
      </section>
    </div>
  );
}
