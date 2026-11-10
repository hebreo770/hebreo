import Link from "next/link";
import { communityPage } from "@/modules/community/context";
import { listConversations, publicMembers } from "@/modules/community/repository";
import { MemberAvatar, timeAgo } from "@/modules/community/ui";

export default async function MessagesPage({ params }: PageProps<"/[lang]/panel/comunidad/mensajes">) {
  const ctx = await communityPage(params);
  if (!ctx) return null;
  const { locale, user, t, base } = ctx;
  const conversations = await listConversations(user.uid);
  const otherOf = (members: string[]) => members.find((uid) => uid !== user.uid) ?? "";
  const profiles = await publicMembers(conversations.map((c) => otherOf(c.members)));

  return (
    <div className="max-w-2xl space-y-3">
      <p className="text-ink-soft">{t("community.messagesText")}</p>
      {conversations.length === 0 ? (
        <p className="card p-6 text-center text-ink-soft">
          {t("community.messagesEmpty")}{" "}
          <Link href={`${base}/companeros`} className="font-semibold text-sea underline underline-offset-4">{t("community.findPartners")}</Link>
        </p>
      ) : (
        <ul className="space-y-2">
          {conversations.map((conversation) => {
            const other = profiles.get(otherOf(conversation.members));
            const unread = conversation.unread[user.uid] ?? 0;
            return (
              <li key={conversation.id}>
                <Link href={`${base}/mensajes/${conversation.id}`} className="card flex items-center gap-3 bg-white p-4" data-testid="conversation">
                  <MemberAvatar member={other} />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{other?.alias ?? t("community.someone")}</span>
                    <span dir="auto" className={`block truncate text-sm ${unread ? "font-semibold text-ink" : "text-ink-soft"}`}>
                      {conversation.lastText || t("community.chatNew")}
                    </span>
                  </span>
                  <span className="flex flex-col items-end gap-1">
                    <span className="text-xs text-ink-soft">{timeAgo(conversation.lastAt, locale)}</span>
                    {unread > 0 && <span className="rounded-full bg-stamp px-2 text-xs leading-5 text-paper">{unread}</span>}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
