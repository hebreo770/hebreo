import Link from "next/link";
import { listOpenSlots } from "@/modules/calls/repository";
import { requestTimeZone, timeFormats } from "@/modules/calls/time";
import { communityPage } from "@/modules/community/context";
import { PostComposer } from "@/modules/community/forms";
import { FEED_PAGE, hiddenAuthorsFor, listChallenges, listFeed, myReactions, publicMembers } from "@/modules/community/repository";
import { isMuted } from "@/modules/community/rules";
import { PostCard } from "@/modules/community/ui";
import { getGameState } from "@/modules/game/repository";

export default async function PlazaPage({ params, searchParams }: PageProps<"/[lang]/panel/comunidad">) {
  const ctx = await communityPage(params);
  if (!ctx) return null;
  const { locale, user, member, t, m, base } = ctx;
  const before = (await searchParams).antes;
  const cursor = typeof before === "string" ? before : undefined;

  const [posts, challenges, game, slots, tz] = await Promise.all([listFeed(cursor), listChallenges(), getGameState(user.uid), listOpenSlots(), requestTimeZone()]);
  const nextGroup = slots.find((s) => s.kind === "group" && s.booked < s.capacity);
  const hidden = await hiddenAuthorsFor(member, posts.map((p) => p.authorUid));
  const visible = posts.filter((p) => !hidden.has(p.authorUid));
  const [authors, reacted] = await Promise.all([
    publicMembers(visible.map((p) => p.authorUid)),
    myReactions(visible.map((p) => p.id), user.uid),
  ]);
  const titles = new Map(challenges.map((c) => [c.id, c.title[locale]]));
  const current = challenges.find((c) => c.status === "active");
  const nextCursor = posts.length === FEED_PAGE ? posts.at(-1)?.createdAt : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <div className="min-w-0 space-y-4">
        {!cursor && !isMuted(member) && <PostComposer m={m} locale={locale} badges={game.badges} />}
        {visible.length === 0 ? (
          <p className="card p-6 text-center text-ink-soft">{t(cursor ? "community.feedEnd" : "community.feedEmpty")}</p>
        ) : (
          visible.map((post) => (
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
              challengeTitle={post.challengeId ? titles.get(post.challengeId) : undefined}
            />
          ))
        )}
        {nextCursor && (
          <Link href={`${base}?antes=${encodeURIComponent(nextCursor)}`} className="btn btn-ghost w-full">{t("community.older")}</Link>
        )}
      </div>

      <aside className="space-y-4">
        {current && (
          <section className="card bg-ink p-5 text-paper" data-testid="current-challenge">
            <p className="text-sm font-semibold text-sun">{t("community.challengeOfWeek")}</p>
            <h2 className="mt-1 font-display text-2xl">{current.title[locale]}</h2>
            <p className="mt-2 text-paper/80">{current.prompt[locale]}</p>
            <Link href={`${base}/desafios/${current.id}`} className="btn mt-4 w-full bg-sun text-ink hover:bg-paper">{t("community.takeChallenge")}</Link>
          </section>
        )}
        {nextGroup && (
          <section className="card bg-white p-5" data-testid="next-group">
            <p className="text-sm font-semibold text-stamp">{t("calls.groupNext")}</p>
            <h2 className="mt-1 font-display text-xl">{nextGroup.title}</h2>
            <p className="text-sm text-ink-soft first-letter:uppercase">{timeFormats(locale, tz).full(nextGroup.startAt)}</p>
            <Link href={user.role === "student" ? `/${locale}/panel/llamadas` : `/${locale}/panel/profesor/agenda`} className="btn btn-ghost btn-small mt-3">
              {t("calls.groupSee")}
            </Link>
          </section>
        )}
        <section className="card p-5">
          <h2 className="font-display text-xl">{t("community.tipTitle")}</h2>
          <p className="mt-1 text-ink-soft">{t("community.tipText")}</p>
        </section>
      </aside>
    </div>
  );
}
