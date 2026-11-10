import Link from "next/link";
import { notFound } from "next/navigation";
import { Chat } from "@/modules/community/Chat";
import { communityPage } from "@/modules/community/context";
import { getConversation, getMember, listMessages, publicMembers } from "@/modules/community/repository";
import { isBlockedBetween, isMuted } from "@/modules/community/rules";
import { MemberAvatar } from "@/modules/community/ui";

export default async function ConversationPage({ params }: PageProps<"/[lang]/panel/comunidad/mensajes/[conversationId]">) {
  const ctx = await communityPage(params);
  if (!ctx) return null;
  const { locale, user, member, t, m, base } = ctx;
  const { conversationId } = await params;

  const conversation = await getConversation(conversationId);
  // Solo las dos personas de la conversación pueden verla.
  if (!conversation || !conversation.members.includes(user.uid)) notFound();
  const otherUid = conversation.members.find((uid) => uid !== user.uid) ?? "";
  const [other, profiles, messages] = await Promise.all([getMember(otherUid), publicMembers([otherUid]), listMessages(conversation.id)]);
  const profile = profiles.get(otherUid);
  const canWrite = !!other && !isBlockedBetween(member, other) && !isMuted(member);

  return (
    <div className="max-w-2xl space-y-3">
      <Link href={`${base}/mensajes`} className="font-semibold text-sea underline underline-offset-4">← {t("community.allMessages")}</Link>
      <div className="flex items-center gap-3">
        <MemberAvatar member={profile} />
        <div>
          <Link href={`${base}/perfil/${otherUid}`} className="font-display text-2xl">{other?.alias ?? t("community.someone")}</Link>
          <p className="text-sm text-ink-soft">{t("community.chatPrivacy")}</p>
        </div>
      </div>
      <Chat m={m} locale={locale} conversationId={conversation.id} me={user.uid} otherAlias={other?.alias ?? ""} initial={messages} canWrite={canWrite} />
    </div>
  );
}
