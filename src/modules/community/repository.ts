import "server-only";
import { Timestamp, type DocumentReference, type DocumentSnapshot, type Query } from "firebase-admin/firestore";
import { cache } from "react";
import { adminDb } from "@/modules/firebase/admin";
import { isRole } from "@/modules/auth/roles";
import { levelFor } from "@/modules/game/progression";
import { gameCol, toGameState } from "@/modules/game/repository";
import { REPORT_REASONS, isBlockedBetween, nextCounter, type LimitedAction, type ReportReason } from "./rules";
import type {
  Challenge,
  ChatMessage,
  Comment,
  Conversation,
  Member,
  PracticeRequest,
  Post,
  PublicMember,
  Report,
} from "./types";

export const membersCol = () => adminDb().collection("community");
export const postsCol = () => adminDb().collection("posts");
export const challengesCol = () => adminDb().collection("challenges");
export const requestsCol = () => adminDb().collection("practiceRequests");
export const conversationsCol = () => adminDb().collection("conversations");
export const reportsCol = () => adminDb().collection("reports");
const limitsCol = () => adminDb().collection("rateLimits");

export const FEED_PAGE = 20;

export const iso = (value: unknown) => (value instanceof Timestamp ? value.toDate().toISOString() : null);

// ---------- Miembros ----------

export function toMember(snap: DocumentSnapshot): Member | null {
  const d = snap.data();
  if (!d) return null;
  return {
    uid: snap.id,
    alias: String(d.alias ?? ""),
    bio: String(d.bio ?? ""),
    role: isRole(d.role) ? d.role : "student",
    visible: d.visible !== false,
    acceptsRequests: d.acceptsRequests !== false,
    blocked: Array.isArray(d.blocked) ? d.blocked : [],
    status: d.status === "muted" ? "muted" : "active",
    mutedUntil: iso(d.mutedUntil),
    joinedAt: iso(d.joinedAt),
  };
}

/** Una sola lectura por pedido aunque la usen el diseño y la página. */
export const getMember = cache(async (uid: string): Promise<Member | null> => toMember(await membersCol().doc(uid).get()));

async function getAllDocs(refs: DocumentReference[]) {
  return refs.length ? adminDb().getAll(...refs) : [];
}

/** Perfil público de varias personas a la vez: alias, avatar, nivel e insignias. */
export async function publicMembers(uids: string[]): Promise<Map<string, PublicMember>> {
  const unique = [...new Set(uids)];
  const [members, games] = await Promise.all([
    getAllDocs(unique.map((uid) => membersCol().doc(uid))),
    getAllDocs(unique.map((uid) => gameCol().doc(uid))),
  ]);
  const result = new Map<string, PublicMember>();
  members.forEach((snap, i) => {
    const member = toMember(snap);
    if (!member) return;
    const game = toGameState(games[i]);
    result.set(member.uid, {
      uid: member.uid,
      alias: member.alias,
      bio: member.bio,
      role: member.role,
      avatar: game.avatar,
      level: levelFor(game.xp).level,
      badges: game.badges,
    });
  });
  return result;
}

/** Bloqueos en las dos direcciones, para filtrar lo que ve cada persona. */
export async function hiddenAuthorsFor(me: Member, authorUids: string[]): Promise<Set<string>> {
  const unique = [...new Set(authorUids)].filter((uid) => uid !== me.uid);
  const snaps = await getAllDocs(unique.map((uid) => membersCol().doc(uid)));
  const hidden = new Set<string>(me.blocked);
  for (const snap of snaps) {
    const other = toMember(snap);
    if (other && isBlockedBetween(me, other)) hidden.add(other.uid);
  }
  return hidden;
}

export async function listDirectory(limit = 60): Promise<Member[]> {
  const snap = await membersCol().where("visible", "==", true).orderBy("joinedAt", "desc").limit(limit).get();
  return snap.docs.map(toMember).filter((m): m is Member => m !== null);
}

export async function listMuted(): Promise<Member[]> {
  const snap = await membersCol().where("status", "==", "muted").limit(50).get();
  return snap.docs.map(toMember).filter((m): m is Member => m !== null);
}

// ---------- Límites ----------

/**
 * Cuenta una acción (publicar, comentar, escribir...) y la rechaza si se pasa del límite
 * o si repite el último texto. Funciona igual con varios servidores porque usa una transacción.
 */
export async function consume(uid: string, action: LimitedAction, text?: string): Promise<"ok" | "limit" | "duplicate"> {
  const ref = limitsCol().doc(`${uid}_${action}`);
  return adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const result = nextCounter(snap.data() as { windowStart: number; count: number; last?: string } | undefined, action, Date.now(), text);
    if (!result.ok) return result.error;
    tx.set(ref, result.value);
    return "ok";
  });
}

// ---------- Publicaciones ----------

export function toPost(snap: DocumentSnapshot): Post | null {
  const d = snap.data();
  if (!d || d.status === "deleted") return null;
  return {
    id: snap.id,
    authorUid: d.authorUid,
    text: String(d.text ?? ""),
    kind: d.kind === "achievement" || d.kind === "challenge" ? d.kind : "post",
    badge: d.badge ?? null,
    challengeId: d.challengeId ?? null,
    status: d.status === "hidden" ? "hidden" : "visible",
    hiddenReason: d.hiddenReason ?? null,
    reactionCount: d.reactionCount ?? 0,
    commentCount: d.commentCount ?? 0,
    createdAt: iso(d.createdAt),
  };
}

async function runPosts(query: Query) {
  return (await query.get()).docs.map(toPost).filter((p): p is Post => p !== null);
}

export async function listFeed(before?: string): Promise<Post[]> {
  let query = postsCol().where("status", "==", "visible").orderBy("createdAt", "desc");
  const cursor = before ? new Date(before) : null;
  if (cursor && !Number.isNaN(cursor.getTime())) query = query.startAfter(Timestamp.fromDate(cursor));
  return runPosts(query.limit(FEED_PAGE));
}

export async function listPostsBy(uid: string, limit = 10): Promise<Post[]> {
  return runPosts(postsCol().where("authorUid", "==", uid).where("status", "==", "visible").orderBy("createdAt", "desc").limit(limit));
}

export async function listChallengeAnswers(challengeId: string): Promise<Post[]> {
  return runPosts(
    postsCol().where("challengeId", "==", challengeId).where("status", "==", "visible").orderBy("createdAt", "desc").limit(50),
  );
}

export async function getPost(id: string): Promise<Post | null> {
  if (!id || id.includes("/")) return null;
  return toPost(await postsCol().doc(id).get());
}

export async function listComments(postId: string): Promise<Comment[]> {
  const snap = await postsCol().doc(postId).collection("comments").orderBy("createdAt", "asc").limit(100).get();
  return snap.docs
    .map((doc) => {
      const d = doc.data();
      return {
        id: doc.id,
        postId,
        authorUid: d.authorUid,
        text: String(d.text ?? ""),
        status: d.status === "hidden" ? "hidden" : "visible",
        createdAt: iso(d.createdAt),
      } satisfies Comment;
    })
    .filter((c) => c.status === "visible");
}

/** Publicaciones a las que esta persona ya aplaudió. */
export async function myReactions(postIds: string[], uid: string): Promise<Set<string>> {
  const snaps = await getAllDocs(postIds.map((id) => postsCol().doc(id).collection("reactions").doc(uid)));
  return new Set(snaps.filter((s) => s.exists).map((s) => s.ref.parent.parent!.id));
}

// ---------- Desafíos ----------

function toChallenge(snap: DocumentSnapshot): Challenge | null {
  const d = snap.data();
  if (!d) return null;
  return {
    id: snap.id,
    title: d.title,
    prompt: d.prompt,
    example: String(d.example ?? ""),
    status: d.status === "closed" ? "closed" : "active",
    answers: d.answers ?? 0,
    createdAt: iso(d.createdAt),
  };
}

export async function listChallenges(): Promise<Challenge[]> {
  const snap = await challengesCol().orderBy("createdAt", "desc").limit(30).get();
  return snap.docs.map(toChallenge).filter((c): c is Challenge => c !== null);
}

export async function getChallenge(id: string): Promise<Challenge | null> {
  if (!id || id.includes("/")) return null;
  return toChallenge(await challengesCol().doc(id).get());
}

/** Respuesta de un alumno a un desafío: una sola por persona, con un identificador fijo. */
export const challengeAnswerId = (challengeId: string, uid: string) => `ch_${challengeId}_${uid}`;

// ---------- Invitaciones y mensajes ----------

export const requestId = (from: string, to: string) => `${from}_${to}`;

function toRequest(snap: DocumentSnapshot): PracticeRequest | null {
  const d = snap.data();
  if (!d) return null;
  return {
    id: snap.id,
    from: d.from,
    to: d.to,
    message: String(d.message ?? ""),
    status: d.status,
    createdAt: iso(d.createdAt),
    respondedAt: iso(d.respondedAt),
  };
}

export async function getRequest(from: string, to: string) {
  return toRequest(await requestsCol().doc(requestId(from, to)).get());
}

export async function pendingRequests(uid: string) {
  const [incoming, outgoing] = await Promise.all([
    requestsCol().where("to", "==", uid).where("status", "==", "pending").limit(50).get(),
    requestsCol().where("from", "==", uid).where("status", "==", "pending").limit(50).get(),
  ]);
  const map = (docs: DocumentSnapshot[]) => docs.map(toRequest).filter((r): r is PracticeRequest => r !== null);
  return { incoming: map(incoming.docs), outgoing: map(outgoing.docs) };
}

function toConversation(snap: DocumentSnapshot): Conversation | null {
  const d = snap.data();
  if (!d) return null;
  return {
    id: snap.id,
    members: d.members ?? [],
    lastText: String(d.lastText ?? ""),
    lastFrom: d.lastFrom ?? null,
    lastAt: iso(d.lastAt),
    unread: d.unread ?? {},
  };
}

export async function getConversation(id: string) {
  if (!id || id.includes("/")) return null;
  return toConversation(await conversationsCol().doc(id).get());
}

export async function listConversations(uid: string): Promise<Conversation[]> {
  const snap = await conversationsCol().where("members", "array-contains", uid).orderBy("lastAt", "desc").limit(50).get();
  return snap.docs.map(toConversation).filter((c): c is Conversation => c !== null);
}

export async function listMessages(conversationId: string, after?: string): Promise<ChatMessage[]> {
  let query: Query = conversationsCol().doc(conversationId).collection("messages").orderBy("createdAt", "desc");
  const cursor = after ? new Date(after) : null;
  if (cursor && !Number.isNaN(cursor.getTime())) query = query.endBefore(Timestamp.fromDate(cursor));
  const snap = await query.limit(60).get();
  return snap.docs
    .map((doc) => ({ id: doc.id, from: doc.data().from, text: String(doc.data().text ?? ""), createdAt: iso(doc.data().createdAt) }))
    .reverse();
}

/** Avisos del menú: invitaciones nuevas y mensajes sin leer. */
export async function inboxCounts(uid: string): Promise<{ requests: number; unread: number }> {
  const [requests, conversations] = await Promise.all([
    requestsCol().where("to", "==", uid).where("status", "==", "pending").count().get(),
    conversationsCol().where("members", "array-contains", uid).limit(50).get(),
  ]);
  const unread = conversations.docs.reduce((sum, doc) => sum + (Number(doc.data().unread?.[uid]) || 0), 0);
  return { requests: requests.data().count, unread };
}

// ---------- Reportes ----------

export const reportId = (reporter: string, type: string, targetId: string) => `${reporter}_${type}_${targetId.replaceAll("/", "-")}`;

function toReport(snap: DocumentSnapshot): Report | null {
  const d = snap.data();
  if (!d) return null;
  return {
    id: snap.id,
    reporterUid: d.reporterUid,
    type: d.type,
    targetId: d.targetId,
    postId: d.postId ?? null,
    targetUid: d.targetUid,
    reason: (REPORT_REASONS as readonly string[]).includes(d.reason) ? (d.reason as ReportReason) : "other",
    note: String(d.note ?? ""),
    status: d.status === "resolved" ? "resolved" : "open",
    createdAt: iso(d.createdAt),
  };
}

export async function openReports(): Promise<Report[]> {
  const snap = await reportsCol().where("status", "==", "open").orderBy("createdAt", "desc").limit(100).get();
  return snap.docs.map(toReport).filter((r): r is Report => r !== null);
}

export async function countOpenReports(): Promise<number> {
  return (await reportsCol().where("status", "==", "open").count().get()).data().count;
}

export async function openReportsFor(targetId: string) {
  return (await reportsCol().where("targetId", "==", targetId).where("status", "==", "open").get()).docs;
}
