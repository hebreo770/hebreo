import { unblockUserAction } from "@/modules/community/actions";
import { communityPage } from "@/modules/community/context";
import { SettingsForm } from "@/modules/community/forms";
import { publicMembers } from "@/modules/community/repository";

export default async function CommunitySettingsPage({ params }: PageProps<"/[lang]/panel/comunidad/ajustes">) {
  const ctx = await communityPage(params);
  if (!ctx) return null;
  const { member, t, m } = ctx;
  const blocked = await publicMembers(member.blocked);

  return (
    <div className="grid max-w-4xl gap-6 lg:grid-cols-2">
      <section className="space-y-3">
        <h2 className="font-display text-2xl">{t("community.settingsTitle")}</h2>
        <p className="text-ink-soft">{t("community.settingsText")}</p>
        <SettingsForm m={m} alias={member.alias} bio={member.bio} visible={member.visible} acceptsRequests={member.acceptsRequests} />
      </section>
      <section className="space-y-3">
        <h2 className="font-display text-2xl">{t("community.blockedTitle")}</h2>
        {member.blocked.length === 0 ? (
          <p className="text-ink-soft">{t("community.blockedEmpty")}</p>
        ) : (
          <ul className="space-y-2">
            {member.blocked.map((uid) => (
              <li key={uid} className="card flex items-center gap-3 p-3" data-testid="blocked-person">
                <span className="min-w-0 flex-1 font-semibold">{blocked.get(uid)?.alias ?? t("community.someone")}</span>
                <form action={unblockUserAction}>
                  <input type="hidden" name="uid" value={uid} />
                  <button type="submit" className="btn btn-ghost btn-small">{t("community.unblock")}</button>
                </form>
              </li>
            ))}
          </ul>
        )}
        <div className="card mt-6 bg-paper-deep p-4">
          <h3 className="font-semibold">{t("community.privacyTitle")}</h3>
          <p className="mt-1 text-sm text-ink-soft">{t("community.privacyText")}</p>
        </div>
      </section>
    </div>
  );
}
