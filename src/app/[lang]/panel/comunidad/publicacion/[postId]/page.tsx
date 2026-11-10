import Link from "next/link";
import { notFound } from "next/navigation";
import { ConfirmForm } from "@/components/ConfirmForm";
import { moderateAction } from "@/modules/community/actions";
import { communityPage } from "@/modules/community/context";
import { CommentForm, ReportButton } from "@/modules/community/forms";
import { getChallenge, getPost, hiddenAuthorsFor, listComments, myReactions, publicMembers } from "@/modules/community/repository";
import { isMuted } from "@/modules/community/rules";
import { MemberAvatar, PostCard, RoleTag, timeAgo } from "@/modules/community/ui";

export default async function PostPage({ params }: PageProps<"/[lang]/panel/comunidad/publicacion/[postId]">) {
  const ctx = await communityPage(params);
  if (!ctx) return null;
  const { locale, user, member, t, m, base } = ctx;
  const { postId } = await params;

  const post = await getPost(postId);
  if (!post || post.status !== "visible") notFound();
  const comments = await listComments(post.id);
  const hidden = await hiddenAuthorsFor(member, [post.authorUid, ...comments.map((c) => c.authorUid)]);
  if (hidden.has(post.authorUid)) notFound();
  const visible = comments.filter((c) => !hidden.has(c.authorUid));
  const [authors, reacted, challenge] = await Promise.all([
    publicMembers([post.authorUid, ...visible.map((c) => c.authorUid)]),
    myReactions([post.id], user.uid),
    post.challengeId ? getChallenge(post.challengeId) : null,
  ]);

  return (
    <div className="max-w-2xl space-y-4">
      <Link href={base} className="font-semibold text-sea underline underline-offset-4">← {t("community.backToPlaza")}</Link>
      <PostCard
        post={post}
        author={authors.get(post.authorUid)}
        locale={locale}
        t={t}
        m={m}
        viewerUid={user.uid}
        isModerator={ctx.isModerator}
        reacted={reacted.has(post.id)}
        challengeTitle={challenge?.title[locale]}
        standalone
      />

      <section className="space-y-3" aria-labelledby="comments-title">
        <h2 id="comments-title" className="font-display text-2xl">{t("community.commentsCount", { n: visible.length })}</h2>
        {visible.length === 0 && <p className="text-ink-soft">{t("community.noComments")}</p>}
        <ul className="space-y-3">
          {visible.map((comment) => {
            const author = authors.get(comment.authorUid);
            const mine = comment.authorUid === user.uid;
            return (
              <li key={comment.id} className="card flex gap-3 bg-white p-4" data-testid="comment">
                <MemberAvatar member={author} size="size-10" />
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm">
                    <Link href={`${base}/perfil/${comment.authorUid}`} className="font-semibold">{author?.alias ?? t("community.someone")}</Link>
                    {author && <RoleTag role={author.role} t={t} />}
                    <span className="text-ink-soft">{timeAgo(comment.createdAt, locale)}</span>
                  </p>
                  <p dir="auto" className="mt-1 whitespace-pre-wrap break-words">{comment.text}</p>
                  {!mine && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <ReportButton m={m} type="comment" targetId={comment.id} postId={post.id} />
                      {ctx.isModerator && (
                        <ConfirmForm
                          action={moderateAction}
                          hidden={{ type: "comment", targetId: comment.id, postId: post.id, decision: "hide" }}
                          triggerLabel={t("community.hide")}
                          title={t("community.hideTitle")}
                          text={t("community.hideText")}
                          confirmLabel={t("community.hide")}
                          cancelLabel={t("common.cancel")}
                        />
                      )}
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        {isMuted(member) ? null : <div className="card bg-white p-4"><CommentForm m={m} postId={post.id} /></div>}
      </section>
    </div>
  );
}
