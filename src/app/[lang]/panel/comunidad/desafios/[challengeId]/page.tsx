import Link from "next/link";
import { notFound } from "next/navigation";
import { communityPage } from "@/modules/community/context";
import { ChallengeAnswerForm } from "@/modules/community/forms";
import { challengeAnswerId, getChallenge, getPost, hiddenAuthorsFor, listChallengeAnswers, myReactions, publicMembers } from "@/modules/community/repository";
import { isMuted } from "@/modules/community/rules";
import { PostCard } from "@/modules/community/ui";
import { CHALLENGE_XP } from "@/modules/game/progression";

export default async function ChallengePage({ params }: PageProps<"/[lang]/panel/comunidad/desafios/[challengeId]">) {
  const ctx = await communityPage(params);
  if (!ctx) return null;
  const { locale, user, member, t, m, base } = ctx;
  const { challengeId } = await params;
  const challenge = await getChallenge(challengeId);
  if (!challenge) notFound();

  const [answers, mine] = await Promise.all([listChallengeAnswers(challenge.id), getPost(challengeAnswerId(challenge.id, user.uid))]);
  const hidden = await hiddenAuthorsFor(member, answers.map((a) => a.authorUid));
  const visible = answers.filter((a) => !hidden.has(a.authorUid));
  const [authors, reacted] = await Promise.all([
    publicMembers(visible.map((a) => a.authorUid)),
    myReactions(visible.map((a) => a.id), user.uid),
  ]);
  const canAnswer = challenge.status === "active" && !mine && !isMuted(member) && user.role === "student";

  return (
    <div className="max-w-2xl space-y-4">
      <Link href={`${base}/desafios`} className="font-semibold text-sea underline underline-offset-4">← {t("community.allChallenges")}</Link>
      <section className="card bg-white p-5">
        <p className="text-sm font-semibold text-stamp">{t(challenge.status === "active" ? "community.challengeActive" : "community.challengeClosed")}</p>
        <h2 className="mt-1 font-display text-3xl">{challenge.title[locale]}</h2>
        <p className="mt-2 text-lg">{challenge.prompt[locale]}</p>
        {locale !== "es" && <p dir="ltr" className="mt-2 text-ink-soft">{challenge.prompt.es}</p>}
        {challenge.example && (
          <p className="mt-3 rounded-xl bg-paper-deep p-3">
            <span className="font-semibold">{t("community.example")}</span> <span dir="ltr">«{challenge.example}»</span>
          </p>
        )}
        {canAnswer && (
          <div className="mt-4 border-t border-line pt-4">
            <p className="mb-3 text-sm text-ink-soft">{t("community.challengeReward", { xp: CHALLENGE_XP })}</p>
            <ChallengeAnswerForm m={m} challengeId={challenge.id} />
          </div>
        )}
        {mine && <p className="mt-4 rounded-lg bg-sea/10 p-3 font-medium text-sea-deep">{t("community.alreadyAnswered")}</p>}
      </section>

      <h2 className="font-display text-2xl">{t("community.answersCount", { n: visible.length })}</h2>
      {visible.length === 0 && <p className="text-ink-soft">{t("community.noAnswers")}</p>}
      {visible.map((post) => (
        <PostCard
          key={post.id}
          post={post}
          author={authors.get(post.authorUid)}
          locale={locale}
          t={t}
          m={m}
          viewerUid={user.uid}
          isModerator={ctx.isModerator}
          reacted={reacted.has(post.id)}
        />
      ))}
    </div>
  );
}
