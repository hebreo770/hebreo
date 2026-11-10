import Link from "next/link";
import { cancelRequestAction, respondRequestAction } from "@/modules/community/actions";
import { communityPage } from "@/modules/community/context";
import { hiddenAuthorsFor, listConversations, listDirectory, pendingRequests, publicMembers } from "@/modules/community/repository";
import { MemberAvatar, RoleTag } from "@/modules/community/ui";

export default async function PeoplePage({ params }: PageProps<"/[lang]/panel/comunidad/companeros">) {
  const ctx = await communityPage(params);
  if (!ctx) return null;
  const { user, member, t, base } = ctx;

  const [directory, requests, conversations] = await Promise.all([
    listDirectory(),
    pendingRequests(user.uid),
    listConversations(user.uid),
  ]);
  const partners = new Set(conversations.flatMap((c) => c.members));
  const others = directory.filter((d) => d.uid !== user.uid);
  const hidden = await hiddenAuthorsFor(member, [
    ...others.map((d) => d.uid),
    ...requests.incoming.map((r) => r.from),
    ...requests.outgoing.map((r) => r.to),
  ]);
  const incoming = requests.incoming.filter((r) => !hidden.has(r.from));
  const outgoing = requests.outgoing.filter((r) => !hidden.has(r.to));
  const people = others.filter((d) => !hidden.has(d.uid));
  const profiles = await publicMembers([...people.map((p) => p.uid), ...incoming.map((r) => r.from), ...outgoing.map((r) => r.to)]);

  return (
    <div className="space-y-8">
      {incoming.length > 0 && (
        <section aria-labelledby="incoming-title" className="space-y-3">
          <h2 id="incoming-title" className="font-display text-2xl">{t("community.incomingTitle")}</h2>
          <ul className="space-y-3">
            {incoming.map((request) => {
              const from = profiles.get(request.from);
              return (
                <li key={request.id} className="card flex flex-wrap items-center gap-4 bg-white p-4" data-testid="incoming-request">
                  <MemberAvatar member={from} />
                  <div className="min-w-0 flex-1">
                    <Link href={`${base}/perfil/${request.from}`} className="font-semibold">{from?.alias ?? t("community.someone")}</Link>
                    <p className="text-sm text-ink-soft">{from ? t("community.levelShort", { level: from.level }) : ""}</p>
                    {request.message && <p dir="auto" className="mt-1">«{request.message}»</p>}
                  </div>
                  <div className="flex gap-2">
                    <form action={respondRequestAction}>
                      <input type="hidden" name="requestId" value={request.id} />
                      <input type="hidden" name="answer" value="accept" />
                      <button type="submit" className="btn btn-primary btn-small">{t("community.accept")}</button>
                    </form>
                    <form action={respondRequestAction}>
                      <input type="hidden" name="requestId" value={request.id} />
                      <input type="hidden" name="answer" value="decline" />
                      <button type="submit" className="btn btn-ghost btn-small">{t("community.decline")}</button>
                    </form>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {outgoing.length > 0 && (
        <section aria-labelledby="outgoing-title" className="space-y-3">
          <h2 id="outgoing-title" className="font-display text-2xl">{t("community.outgoingTitle")}</h2>
          <ul className="space-y-2">
            {outgoing.map((request) => (
              <li key={request.id} className="card flex items-center gap-3 p-3">
                <MemberAvatar member={profiles.get(request.to)} size="size-10" />
                <span className="min-w-0 flex-1 font-semibold">{profiles.get(request.to)?.alias ?? t("community.someone")}</span>
                <form action={cancelRequestAction}>
                  <input type="hidden" name="to" value={request.to} />
                  <button type="submit" className="btn btn-ghost btn-small">{t("community.cancelRequest")}</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-labelledby="people-title" className="space-y-3">
        <h2 id="people-title" className="font-display text-2xl">{t("community.peopleTitle")}</h2>
        <p className="text-ink-soft">{t("community.peopleText")}</p>
        {people.length === 0 ? (
          <p className="card p-6 text-center text-ink-soft">{t("community.peopleEmpty")}</p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {people.map((person) => {
              const profile = profiles.get(person.uid);
              return (
                <li key={person.uid}>
                  <Link href={`${base}/perfil/${person.uid}`} className="card flex h-full items-center gap-4 bg-white p-4 transition hover:-translate-y-0.5" data-testid="person">
                    <MemberAvatar member={profile} size="size-14" />
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="truncate font-semibold">{person.alias}</span>
                        <RoleTag role={person.role} t={t} />
                      </span>
                      <span className="block text-sm text-ink-soft">
                        {profile ? t("community.levelShort", { level: profile.level }) : ""}
                        {partners.has(person.uid) ? ` · ${t("community.partner")}` : ""}
                      </span>
                      {person.bio && <span dir="auto" className="mt-1 line-clamp-2 block text-sm">{person.bio}</span>}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
