import Link from "next/link";
import { ConfirmForm } from "@/components/ConfirmForm";
import { setChallengeStatusAction } from "@/modules/community/actions";
import { communityPage } from "@/modules/community/context";
import { ChallengeForm } from "@/modules/community/forms";
import { listChallenges } from "@/modules/community/repository";

export default async function ChallengesPage({ params }: PageProps<"/[lang]/panel/comunidad/desafios">) {
  const ctx = await communityPage(params);
  if (!ctx) return null;
  const { locale, t, m, base } = ctx;
  const challenges = (await listChallenges()).sort((a, b) => (a.status === b.status ? 0 : a.status === "active" ? -1 : 1));

  return (
    <div className="space-y-6">
      <p className="text-lg text-ink-soft">{t("community.challengesText")}</p>
      {challenges.length === 0 && <p className="card p-6 text-center text-ink-soft">{t("community.noChallenges")}</p>}
      <ul className="grid gap-4 md:grid-cols-2">
        {challenges.map((challenge) => (
          <li key={challenge.id} className={`card flex flex-col p-5 ${challenge.status === "active" ? "bg-white" : "opacity-75"}`} data-testid="challenge">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`badge ${challenge.status === "active" ? "bg-sea/15 text-sea-deep" : ""}`}>
                {t(challenge.status === "active" ? "community.challengeActive" : "community.challengeClosed")}
              </span>
              <span className="text-sm text-ink-soft">{t("community.answersCount", { n: challenge.answers })}</span>
            </div>
            <h2 className="mt-2 font-display text-2xl">{challenge.title[locale]}</h2>
            <p className="mt-1 flex-1 text-ink-soft">{challenge.prompt[locale]}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Link href={`${base}/desafios/${challenge.id}`} className="btn btn-primary btn-small">
                {t(challenge.status === "active" ? "community.takeChallenge" : "community.seeAnswers")}
              </Link>
              {ctx.isModerator && (
                <ConfirmForm
                  action={setChallengeStatusAction}
                  hidden={{ challengeId: challenge.id, status: challenge.status === "active" ? "closed" : "active" }}
                  triggerLabel={t(challenge.status === "active" ? "community.closeChallenge" : "community.reopenChallenge")}
                  title={t(challenge.status === "active" ? "community.closeChallenge" : "community.reopenChallenge")}
                  text={t("community.challengeStatusText")}
                  confirmLabel={t("common.confirm")}
                  cancelLabel={t("common.cancel")}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
      {ctx.isModerator && <ChallengeForm m={m} />}
    </div>
  );
}
