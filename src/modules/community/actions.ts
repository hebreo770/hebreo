"use server";

import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requestLocale, requireRole, requireUser } from "@/modules/auth/session";
import { adminDb } from "@/modules/firebase/admin";
import { CHALLENGE_XP } from "@/modules/game/progression";
import { gameCol, getGameState } from "@/modules/game/repository";
import { logError } from "@/modules/observability/logger";
import { getUser, writeAudit } from "@/modules/users/repository";
import { allowAction } from "@/modules/security/limits";
import { notifyLater } from "@/modules/notify/service";
import { BADGES } from "@/modules/game/progression";
import {
  challengeAnswerId,
  challengesCol,
  consume,
  conversationsCol,
  getMember,
  membersCol,
  postsCol,
  reportId,
  reportsCol,
  requestId,
  requestsCol,
  openReportsFor,
  toMember,
  iso,
  listMessages,
} from "./repository";
import {
  AUTO_HIDE_REPORTS,
  MUTE_DAYS,
  REPORT_REASONS,
  REQUEST_COOLDOWN_DAYS,
  checkAlias,
  checkText,
  isBlockedBetween,
  isMuted,
  pairId,
} from "./rules";
import type { ChatMessage, Member } from "./types";

export type CommunityState = { status: "idle" | "ok" | "error"; error?: string; draft?: string; n: number };
type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

const MODERATORS = ["teacher", "admin"] as const;

function refresh() {
  // Actualiza la comunidad y los avisos del menú.
  revalidatePath("/[lang]/panel", "layout");
}

function fail(prev: CommunityState, error: string, draft?: string): CommunityState {
  return { status: "error", error, draft, n: prev.n + 1 };
}

const limitError = (result: "limit" | "duplicate") => (result === "limit" ? "community.errorLimit" : "community.errorDuplicate");

/** Persona de la sesión y su perfil en la comunidad (null si todavía no se sumó). */
async function me() {
  const user = await requireUser(await requestLocale());
  return { user, member: await getMember(user.uid) };
}

/** Para publicar, comentar, invitar o escribir: ser miembro y no estar silenciado. */
async function activeMember(): Promise<{ ok: true; member: Member } | { ok: false; error: string }> {
  const { member } = await me();
  if (!member) return { ok: false, error: "community.errorNotMember" };
  if (isMuted(member)) return { ok: false, error: "community.errorMuted" };
  return { ok: true, member };
}

const checkbox = (value: FormDataEntryValue | null) => value === "on" || value === "true";

// ---------- Sumarse y perfil ----------

export async function joinCommunityAction(prev: CommunityState, form: FormData): Promise<CommunityState> {
  const { user, member } = await me();
  if (member) return { status: "ok", n: prev.n + 1 };
  const alias = checkAlias(String(form.get("alias") ?? ""));
  if (!alias) return fail(prev, "community.errorAlias");
  const bio = checkText(String(form.get("bio") ?? ""), "bio");
  if (!bio.ok) return fail(prev, bio.error);
  if (!checkbox(form.get("adult"))) return fail(prev, "community.errorAdult");
  if (!checkbox(form.get("rules"))) return fail(prev, "community.errorRules");

  try {
    await membersCol().doc(user.uid).set({
      alias,
      aliasLower: alias.toLowerCase(),
      bio: bio.text,
      role: user.role,
      visible: checkbox(form.get("visible")),
      acceptsRequests: checkbox(form.get("acceptsRequests")),
      blocked: [],
      status: "active",
      mutedUntil: null,
      adultConfirmedAt: FieldValue.serverTimestamp(),
      rulesAcceptedAt: FieldValue.serverTimestamp(),
      joinedAt: FieldValue.serverTimestamp(),
    });
  } catch (error) {
    logError("community.join", error);
    return fail(prev, "common.error");
  }
  refresh();
  return { status: "ok", n: prev.n + 1 };
}

export async function updateCommunityProfileAction(prev: CommunityState, form: FormData): Promise<CommunityState> {
  const { member } = await me();
  if (!member) return fail(prev, "community.errorNotMember");
  const alias = checkAlias(String(form.get("alias") ?? ""));
  if (!alias) return fail(prev, "community.errorAlias");
  const bio = checkText(String(form.get("bio") ?? ""), "bio");
  if (!bio.ok) return fail(prev, bio.error);
  try {
    await membersCol().doc(member.uid).update({
      alias,
      aliasLower: alias.toLowerCase(),
      bio: bio.text,
      visible: checkbox(form.get("visible")),
      acceptsRequests: checkbox(form.get("acceptsRequests")),
    });
  } catch (error) {
    logError("community.updateProfile", error);
    return fail(prev, "common.error");
  }
  refresh();
  return { status: "ok", n: prev.n + 1 };
}

// ---------- Publicaciones ----------

const postSchema = z.object({
  kind: z.enum(["post", "achievement", "challenge"]),
  text: z.string().max(2000),
  badge: z.string().max(40).optional(),
  challengeId: z.string().max(60).optional(),
});

export async function createPostAction(prev: CommunityState, form: FormData): Promise<CommunityState> {
  const parsed = postSchema.safeParse({
    kind: form.get("kind") ?? "post",
    text: form.get("text") ?? "",
    badge: form.get("badge") || undefined,
    challengeId: form.get("challengeId") || undefined,
  });
  if (!parsed.success) return fail(prev, "common.error");
  const { kind, badge, challengeId } = parsed.data;
  const draft = parsed.data.text;

  const access = await activeMember();
  if (!access.ok) return fail(prev, access.error, draft);
  const uid = access.member.uid;

  // Compartir un logro puede ir sin texto; lo demás tiene que tener algo escrito.
  let text = "";
  if (!(kind === "achievement" && draft.trim() === "")) {
    const checked = checkText(draft, "post");
    if (!checked.ok) return fail(prev, checked.error, draft);
    text = checked.text;
  }

  const limit = await consume(uid, "post", text || undefined);
  if (limit !== "ok") return fail(prev, limitError(limit), draft);

  const base = {
    authorUid: uid,
    text,
    kind,
    status: "visible",
    hiddenReason: null,
    reactionCount: 0,
    commentCount: 0,
    reportCount: 0,
    createdAt: FieldValue.serverTimestamp(),
  };

  try {
    if (kind === "post") {
      await postsCol().add({ ...base, badge: null, challengeId: null });
    } else if (kind === "achievement") {
      const game = await getGameState(uid);
      if (!badge || !game.badges.includes(badge)) return fail(prev, "community.errorBadge", draft);
      const ref = postsCol().doc(`ach_${badge}_${uid}`);
      const created = await adminDb().runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists) return false;
        tx.create(ref, { ...base, badge, challengeId: null });
        return true;
      });
      if (!created) return fail(prev, "community.errorAlreadyShared", draft);
    } else {
      if (!challengeId || challengeId.includes("/")) return fail(prev, "common.error", draft);
      const challengeRef = challengesCol().doc(challengeId);
      const ref = postsCol().doc(challengeAnswerId(challengeId, uid));
      const outcome = await adminDb().runTransaction(async (tx) => {
        const [challenge, existing, game] = await Promise.all([tx.get(challengeRef), tx.get(ref), tx.get(gameCol().doc(uid))]);
        if (!challenge.exists || challenge.data()?.status !== "active") return "closed";
        if (existing.exists) return "exists";
        tx.create(ref, { ...base, badge: null, challengeId });
        tx.update(challengeRef, { answers: FieldValue.increment(1) });
        // Aprender da puntos: responder un desafío en español suma experiencia una vez por desafío.
        const firstChallenge = !(game.data()?.badges ?? []).includes("first_challenge");
        tx.set(
          gameCol().doc(uid),
          { uid, xp: FieldValue.increment(CHALLENGE_XP), ...(firstChallenge ? { badges: FieldValue.arrayUnion("first_challenge") } : {}) },
          { merge: true },
        );
        return firstChallenge ? "first" : "ok";
      });
      if (outcome === "first") {
        const info = BADGES.first_challenge;
        notifyLater(uid, "badge_earned", { badge_es: info.title.es, badge_he: info.title.he }, "/panel/juego");
      }
      if (outcome === "closed") return fail(prev, "community.errorClosed", draft);
      if (outcome === "exists") return fail(prev, "community.errorAlreadyAnswered", draft);
    }
  } catch (error) {
    logError("community.createPost", error);
    return fail(prev, "common.error", draft);
  }
  refresh();
  return { status: "ok", n: prev.n + 1 };
}

/** La persona que escribió puede borrar su publicación. */
export async function deletePostAction(form: FormData): Promise<void> {
  const { user } = await me();
  const postId = String(form.get("postId") ?? "");
  if (!postId || postId.includes("/")) return;
  const ref = postsCol().doc(postId);
  const snap = await ref.get();
  if (!snap.exists || snap.data()?.authorUid !== user.uid) return;
  await ref.update({ status: "deleted", deletedAt: FieldValue.serverTimestamp() });
  refresh();
}

export async function toggleReactionAction(postId: string): Promise<Result<{ reacted: boolean; count: number }>> {
  const { member } = await me();
  if (!member) return { ok: false, error: "community.errorNotMember" };
  if (typeof postId !== "string" || !postId || postId.includes("/")) return { ok: false, error: "common.error" };
  const postRef = postsCol().doc(postId);
  const reactionRef = postRef.collection("reactions").doc(member.uid);
  if (!(await allowAction(member.uid, "reaction"))) return { ok: false, error: "community.errorLimit" };
  try {
    const result = await adminDb().runTransaction(async (tx) => {
      const [post, reaction] = await Promise.all([tx.get(postRef), tx.get(reactionRef)]);
      const data = post.data();
      if (!data || data.status !== "visible") return null;
      if (data.authorUid === member.uid) return null;
      const count = data.reactionCount ?? 0;
      if (reaction.exists) {
        tx.delete(reactionRef);
        tx.update(postRef, { reactionCount: FieldValue.increment(-1) });
        return { reacted: false, count: Math.max(0, count - 1) };
      }
      tx.create(reactionRef, { at: FieldValue.serverTimestamp() });
      tx.update(postRef, { reactionCount: FieldValue.increment(1) });
      return { reacted: true, count: count + 1 };
    });
    if (!result) return { ok: false, error: "community.errorNotFound" };
    return { ok: true, ...result };
  } catch (error) {
    logError("community.reaction", error);
    return { ok: false, error: "common.error" };
  }
}

export async function addCommentAction(prev: CommunityState, form: FormData): Promise<CommunityState> {
  const postId = String(form.get("postId") ?? "");
  const draft = String(form.get("text") ?? "");
  const access = await activeMember();
  if (!access.ok) return fail(prev, access.error, draft);
  if (!postId || postId.includes("/")) return fail(prev, "common.error", draft);
  const checked = checkText(draft, "comment");
  if (!checked.ok) return fail(prev, checked.error, draft);

  const postRef = postsCol().doc(postId);
  const post = await postRef.get();
  if (!post.exists || post.data()?.status !== "visible") return fail(prev, "community.errorNotFound", draft);
  const author = toMember(await membersCol().doc(post.data()!.authorUid).get());
  if (author && isBlockedBetween(access.member, author)) return fail(prev, "community.errorBlocked", draft);

  const limit = await consume(access.member.uid, "comment", checked.text);
  if (limit !== "ok") return fail(prev, limitError(limit), draft);
  try {
    const batch = adminDb().batch();
    batch.create(postRef.collection("comments").doc(), {
      authorUid: access.member.uid,
      text: checked.text,
      status: "visible",
      reportCount: 0,
      createdAt: FieldValue.serverTimestamp(),
    });
    batch.update(postRef, { commentCount: FieldValue.increment(1) });
    await batch.commit();
  } catch (error) {
    logError("community.comment", error);
    return fail(prev, "common.error", draft);
  }
  refresh();
  return { status: "ok", n: prev.n + 1 };
}

// ---------- Reportes y bloqueos ----------

const reportSchema = z.object({
  type: z.enum(["post", "comment", "user"]),
  targetId: z.string().min(1).max(200).refine((v) => !v.includes("/")),
  postId: z.string().max(200).refine((v) => !v.includes("/")).optional(),
  reason: z.enum(REPORT_REASONS),
  note: z.string().max(300).optional(),
});

export async function reportAction(prev: CommunityState, form: FormData): Promise<CommunityState> {
  const { member } = await me();
  if (!member) return fail(prev, "community.errorNotMember");
  const parsed = reportSchema.safeParse({
    type: form.get("type"),
    targetId: form.get("targetId"),
    postId: form.get("postId") || undefined,
    reason: form.get("reason"),
    note: form.get("note") || undefined,
  });
  if (!parsed.success) return fail(prev, "community.errorReason");
  const { type, targetId, postId, reason } = parsed.data;
  const note = parsed.data.note ? parsed.data.note.trim().slice(0, 300) : "";

  const targetRef =
    type === "post"
      ? postsCol().doc(targetId)
      : type === "comment" && postId
        ? postsCol().doc(postId).collection("comments").doc(targetId)
        : type === "user"
          ? membersCol().doc(targetId)
          : null;
  if (!targetRef) return fail(prev, "common.error");

  const limit = await consume(member.uid, "report");
  if (limit !== "ok") return fail(prev, "community.errorLimit");

  try {
    const outcome = await adminDb().runTransaction(async (tx) => {
      const ref = reportsCol().doc(reportId(member.uid, type, targetId));
      const [target, existing] = await Promise.all([tx.get(targetRef), tx.get(ref)]);
      if (!target.exists) return "missing";
      const targetUid = type === "user" ? target.id : String(target.data()?.authorUid);
      if (targetUid === member.uid) return "self";
      if (existing.exists) return "exists";
      tx.create(ref, {
        reporterUid: member.uid,
        type,
        targetId,
        postId: type === "comment" ? postId : type === "post" ? targetId : null,
        targetUid,
        reason,
        note,
        status: "open",
        createdAt: FieldValue.serverTimestamp(),
      });
      if (type !== "user") {
        const count = (target.data()?.reportCount ?? 0) + 1;
        // Con varios reportes de personas distintas, se oculta hasta que lo revise un moderador.
        const hide = count >= AUTO_HIDE_REPORTS && target.data()?.status === "visible";
        tx.update(targetRef, { reportCount: count, ...(hide ? { status: "hidden", hiddenReason: "reports" } : {}) });
      }
      return "ok";
    });
    if (outcome === "missing") return fail(prev, "community.errorNotFound");
    if (outcome === "self") return fail(prev, "community.errorSelf");
    if (outcome === "exists") return fail(prev, "community.errorAlreadyReported");
  } catch (error) {
    logError("community.report", error);
    return fail(prev, "common.error");
  }
  refresh();
  return { status: "ok", n: prev.n + 1 };
}

/** Bloquear corta todo contacto en las dos direcciones y cancela las invitaciones pendientes. */
export async function blockUserAction(form: FormData): Promise<void> {
  const { member } = await me();
  const target = String(form.get("uid") ?? "");
  if (!member || !target || target === member.uid || target.includes("/")) return;
  const batch = adminDb().batch();
  batch.update(membersCol().doc(member.uid), { blocked: FieldValue.arrayUnion(target) });
  for (const [from, to] of [
    [member.uid, target],
    [target, member.uid],
  ]) {
    const snap = await requestsCol().doc(requestId(from, to)).get();
    if (snap.data()?.status === "pending") batch.update(snap.ref, { status: "cancelled", respondedAt: FieldValue.serverTimestamp() });
  }
  await batch.commit();
  refresh();
}

export async function unblockUserAction(form: FormData): Promise<void> {
  const { member } = await me();
  const target = String(form.get("uid") ?? "");
  if (!member || !target) return;
  await membersCol().doc(member.uid).update({ blocked: FieldValue.arrayRemove(target) });
  refresh();
}

// ---------- Invitaciones para practicar ----------

export async function sendRequestAction(prev: CommunityState, form: FormData): Promise<CommunityState> {
  const to = String(form.get("to") ?? "");
  const draft = String(form.get("message") ?? "");
  const access = await activeMember();
  if (!access.ok) return fail(prev, access.error, draft);
  const from = access.member;
  if (!to || to.includes("/")) return fail(prev, "common.error", draft);
  if (to === from.uid) return fail(prev, "community.errorSelf", draft);
  const message = checkText(draft, "request");
  if (!message.ok) return fail(prev, message.error, draft);

  const target = toMember(await membersCol().doc(to).get());
  if (!target) return fail(prev, "community.errorNotFound", draft);
  if (isBlockedBetween(from, target)) return fail(prev, "community.errorBlocked", draft);
  if (!target.acceptsRequests) return fail(prev, "community.errorNoRequests", draft);

  const [conversation, mine, theirs] = await Promise.all([
    conversationsCol().doc(pairId(from.uid, to)).get(),
    requestsCol().doc(requestId(from.uid, to)).get(),
    requestsCol().doc(requestId(to, from.uid)).get(),
  ]);
  if (conversation.exists) return fail(prev, "community.errorAlreadyPartners", draft);
  if (theirs.data()?.status === "pending") return fail(prev, "community.errorTheyInvited", draft);
  const previous = mine.data();
  if (previous?.status === "pending") return fail(prev, "community.errorPending", draft);
  if (previous?.status === "declined" && previous.respondedAt instanceof Timestamp) {
    const days = (Date.now() - previous.respondedAt.toMillis()) / 86_400_000;
    if (days < REQUEST_COOLDOWN_DAYS) return fail(prev, "community.errorCooldown", draft);
  }

  const limit = await consume(from.uid, "request");
  if (limit !== "ok") return fail(prev, "community.errorLimit", draft);
  try {
    await mine.ref.set({
      from: from.uid,
      to,
      message: message.text,
      status: "pending",
      createdAt: FieldValue.serverTimestamp(),
      respondedAt: null,
    });
  } catch (error) {
    logError("community.sendRequest", error);
    return fail(prev, "common.error", draft);
  }
  notifyLater(to, "request_received", { name: from.alias }, "/panel/comunidad/companeros");
  refresh();
  return { status: "ok", n: prev.n + 1 };
}

/** Aceptar o rechazar. Recién al aceptar se abre la conversación: hace falta el sí de las dos partes. */
export async function respondRequestAction(form: FormData): Promise<void> {
  const { member } = await me();
  const id = String(form.get("requestId") ?? "");
  const accept = form.get("answer") === "accept";
  if (!member || !id || id.includes("/")) return;
  const ref = requestsCol().doc(id);
  try {
    const acceptedFrom = await adminDb().runTransaction(async (tx): Promise<string | null> => {
      const snap = await tx.get(ref);
      const data = snap.data();
      if (!data || data.status !== "pending" || data.to !== member.uid) return null;
      const fromMember = toMember(await tx.get(membersCol().doc(data.from)));
      if (accept && fromMember && !isBlockedBetween(member, fromMember)) {
        const conversationRef = conversationsCol().doc(pairId(data.from, data.to));
        tx.set(conversationRef, {
          members: [data.from, data.to].sort(),
          lastText: "",
          lastFrom: null,
          lastAt: FieldValue.serverTimestamp(),
          unread: { [data.from]: 0, [data.to]: 0 },
          createdAt: FieldValue.serverTimestamp(),
        });
        tx.update(ref, { status: "accepted", respondedAt: FieldValue.serverTimestamp() });
        return data.from as string;
      }
      tx.update(ref, { status: "declined", respondedAt: FieldValue.serverTimestamp() });
      return null;
    });
    if (acceptedFrom) notifyLater(acceptedFrom, "request_accepted", { name: member.alias }, "/panel/comunidad/mensajes");
  } catch (error) {
    logError("community.respondRequest", error);
  }
  refresh();
}

export async function cancelRequestAction(form: FormData): Promise<void> {
  const { user } = await me();
  const to = String(form.get("to") ?? "");
  if (!to || to.includes("/")) return;
  const ref = requestsCol().doc(requestId(user.uid, to));
  const snap = await ref.get();
  if (snap.data()?.status !== "pending") return;
  await ref.update({ status: "cancelled", respondedAt: FieldValue.serverTimestamp() });
  refresh();
}

// ---------- Mensajes privados ----------

async function conversationAccess(conversationId: string) {
  const { member } = await me();
  if (!member || typeof conversationId !== "string" || !conversationId || conversationId.includes("/")) return null;
  const snap = await conversationsCol().doc(conversationId).get();
  const members: string[] = snap.data()?.members ?? [];
  if (!members.includes(member.uid)) return null;
  const otherUid = members.find((uid) => uid !== member.uid)!;
  const other = toMember(await membersCol().doc(otherUid).get());
  return { member, other, otherUid, ref: snap.ref, unread: Number(snap.data()?.unread?.[member.uid]) || 0 };
}

export async function sendChatMessageAction(conversationId: string, raw: string): Promise<Result<{ message: ChatMessage }>> {
  const access = await conversationAccess(conversationId);
  if (!access) return { ok: false, error: "community.errorNotFound" };
  if (isMuted(access.member)) return { ok: false, error: "community.errorMuted" };
  if (!access.other || isBlockedBetween(access.member, access.other)) return { ok: false, error: "community.errorBlocked" };
  const checked = checkText(String(raw ?? ""), "message");
  if (!checked.ok) return { ok: false, error: checked.error };
  const limit = await consume(access.member.uid, "message");
  if (limit !== "ok") return { ok: false, error: "community.errorLimit" };

  try {
    const messageRef = access.ref.collection("messages").doc();
    const now = Timestamp.now();
    const batch = adminDb().batch();
    batch.create(messageRef, { from: access.member.uid, text: checked.text, createdAt: now });
    batch.update(access.ref, {
      lastText: checked.text.slice(0, 80),
      lastFrom: access.member.uid,
      lastAt: now,
      [`unread.${access.otherUid}`]: FieldValue.increment(1),
    });
    await batch.commit();
    return { ok: true, message: { id: messageRef.id, from: access.member.uid, text: checked.text, createdAt: iso(now) } };
  } catch (error) {
    logError("community.sendMessage", error);
    return { ok: false, error: "common.error" };
  }
}

/** Mensajes nuevos de la conversación (la pantalla pregunta cada pocos segundos) y marca todo como leído. */
export async function pollMessagesAction(conversationId: string, after: string | null): Promise<Result<{ messages: ChatMessage[] }>> {
  const access = await conversationAccess(conversationId);
  if (!access) return { ok: false, error: "community.errorNotFound" };
  const messages = await listMessages(conversationId, after ?? undefined);
  if (access.unread > 0) await access.ref.update({ [`unread.${access.member.uid}`]: 0 }).catch((e) => logError("community.markRead", e));
  return { ok: true, messages };
}

// ---------- Moderación (profesor y administrador) ----------

async function requireModerator() {
  return requireRole(await requestLocale(), MODERATORS);
}

async function resolveReports(targetId: string, outcome: string, moderatorUid: string) {
  const docs = await openReportsFor(targetId);
  if (!docs.length) return;
  const batch = adminDb().batch();
  for (const doc of docs) {
    batch.update(doc.ref, { status: "resolved", outcome, resolvedBy: moderatorUid, resolvedAt: FieldValue.serverTimestamp() });
  }
  await batch.commit();
}

const moderateSchema = z.object({
  type: z.enum(["post", "comment", "user"]),
  targetId: z.string().min(1).max(200).refine((v) => !v.includes("/")),
  postId: z.string().max(200).refine((v) => !v.includes("/")).optional(),
  decision: z.enum(["hide", "keep", "mute", "dismiss"]),
});

/** Decide sobre un contenido o una persona reportada y cierra sus reportes. */
export async function moderateAction(form: FormData): Promise<void> {
  const moderator = await requireModerator();
  const parsed = moderateSchema.safeParse({
    type: form.get("type"),
    targetId: form.get("targetId"),
    postId: form.get("postId") || undefined,
    decision: form.get("decision"),
  });
  if (!parsed.success) return;
  const { type, targetId, postId, decision } = parsed.data;
  try {
    if (type === "user") {
      if (decision === "mute" && (await canMute(moderator, targetId))) await setMuted(targetId, MUTE_DAYS);
    } else {
      const ref = type === "post" ? postsCol().doc(targetId) : postId ? postsCol().doc(postId).collection("comments").doc(targetId) : null;
      if (!ref) return;
      if (decision === "hide") await ref.update({ status: "hidden", hiddenReason: "moderator" });
      // Revisado y aprobado: vuelve a verse y el contador de reportes empieza de cero.
      if (decision === "keep") await ref.update({ status: "visible", hiddenReason: null, reportCount: 0 });
    }
    await resolveReports(targetId, decision, moderator.uid);
    await writeAudit({ actorUid: moderator.uid, action: `community.${decision}`, target: `${type}:${targetId}` });
  } catch (error) {
    logError("community.moderate", error);
  }
  refresh();
}

/** Un profesor solo puede limitar alumnos; un administrador, también a profesores. Nadie limita a un administrador ni a sí mismo. */
async function canMute(moderator: { uid: string; role: string }, targetUid: string): Promise<boolean> {
  if (targetUid === moderator.uid) return false;
  const target = await getUser(targetUid);
  if (!target || target.role === "admin") return false;
  return target.role === "student" || moderator.role === "admin";
}

async function setMuted(uid: string, days: number | null) {
  await membersCol().doc(uid).update(
    days === null
      ? { status: "active", mutedUntil: null }
      : { status: "muted", mutedUntil: days > 0 ? Timestamp.fromMillis(Date.now() + days * 86_400_000) : null },
  );
}

export async function setMutedAction(form: FormData): Promise<void> {
  const moderator = await requireModerator();
  const uid = String(form.get("uid") ?? "");
  const mode = String(form.get("mode") ?? "");
  if (!uid || uid.includes("/") || !["week", "forever", "lift"].includes(mode)) return;
  if (!(await canMute(moderator, uid))) return;
  try {
    await setMuted(uid, mode === "lift" ? null : mode === "week" ? MUTE_DAYS : 0);
    await writeAudit({ actorUid: moderator.uid, action: `community.mute.${mode}`, target: uid });
  } catch (error) {
    logError("community.setMuted", error);
  }
  refresh();
}

const challengeSchema = z.object({
  titleEs: z.string().trim().min(3).max(80),
  titleHe: z.string().trim().min(2).max(80),
  promptEs: z.string().trim().min(10).max(400),
  promptHe: z.string().trim().min(5).max(400),
  example: z.string().trim().max(200),
});

export async function createChallengeAction(prev: CommunityState, form: FormData): Promise<CommunityState> {
  const moderator = await requireModerator();
  const parsed = challengeSchema.safeParse(Object.fromEntries(["titleEs", "titleHe", "promptEs", "promptHe", "example"].map((k) => [k, form.get(k) ?? ""])));
  if (!parsed.success) return fail(prev, "community.errorChallengeFields");
  const { titleEs, titleHe, promptEs, promptHe, example } = parsed.data;
  try {
    const ref = await challengesCol().add({
      title: { es: titleEs, he: titleHe },
      prompt: { es: promptEs, he: promptHe },
      example,
      status: "active",
      answers: 0,
      createdBy: moderator.uid,
      createdAt: FieldValue.serverTimestamp(),
    });
    await writeAudit({ actorUid: moderator.uid, action: "community.challenge.create", target: ref.id });
  } catch (error) {
    logError("community.createChallenge", error);
    return fail(prev, "common.error");
  }
  refresh();
  return { status: "ok", n: prev.n + 1 };
}

export async function setChallengeStatusAction(form: FormData): Promise<void> {
  const moderator = await requireModerator();
  const id = String(form.get("challengeId") ?? "");
  const status = form.get("status") === "closed" ? "closed" : "active";
  if (!id || id.includes("/")) return;
  await challengesCol().doc(id).update({ status });
  await writeAudit({ actorUid: moderator.uid, action: `community.challenge.${status}`, target: id });
  refresh();
}
