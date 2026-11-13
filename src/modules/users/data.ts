import "server-only";
import { FieldPath, FieldValue, Timestamp, type DocumentReference, type DocumentSnapshot, type Query } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/modules/firebase/admin";

const db = () => adminDb();

/** Fechas legibles en el archivo de datos. */
function plain(value: unknown): unknown {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map(plain);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, plain(v)]));
  return value;
}

const docs = async (query: Query) => (await query.get()).docs;
const rows = (list: DocumentSnapshot[]) => list.map((d) => ({ id: d.id, ...(plain(d.data()) as object) }));

/** Consultas de todo lo que pertenece a una persona. */
function ownedQueries(uid: string) {
  return {
    progress: db().collection("progress").where("uid", "==", uid),
    attempts: db().collection("attempts").where("uid", "==", uid),
    missionRuns: db().collection("missionRuns").where("uid", "==", uid),
    notifications: db().collection("notifications").where("uid", "==", uid),
    assignments: db().collection("assignments").where("studentUid", "==", uid),
    teacherNotes: db().collection("notes").where("studentUid", "==", uid),
    planRequests: db().collection("planRequests").where("uid", "==", uid),
    bookings: db().collection("bookings").where("studentUid", "==", uid),
    certificates: db().collection("certificates").where("uid", "==", uid),
    reportsMade: db().collection("reports").where("reporterUid", "==", uid),
    posts: db().collection("posts").where("authorUid", "==", uid),
    comments: db().collectionGroup("comments").where("authorUid", "==", uid),
    requestsSent: db().collection("practiceRequests").where("from", "==", uid),
    requestsReceived: db().collection("practiceRequests").where("to", "==", uid),
    conversations: db().collection("conversations").where("members", "array-contains", uid),
  };
}

const singleDocs = (uid: string) => ({
  profile: db().collection("users").doc(uid),
  game: db().collection("game").doc(uid),
  community: db().collection("community").doc(uid),
  subscription: db().collection("subscriptions").doc(uid),
  weekAccess: db().collection("access").doc(uid),
});

/** Todos los datos de una persona, para descargarlos. De las conversaciones, solo sus propios mensajes. */
export async function exportUserData(uid: string) {
  const singles = singleDocs(uid);
  const queries = ownedQueries(uid);
  const result: Record<string, unknown> = { exportedAt: new Date().toISOString() };
  for (const [name, ref] of Object.entries(singles)) {
    const snap = await ref.get();
    result[name] = snap.exists ? plain(snap.data()) : null;
  }
  for (const [name, query] of Object.entries(queries)) {
    if (name === "conversations") continue;
    result[name] = rows(await docs(query));
  }
  result.codesRedeemed = rows(await docs(db().collection("planCodes").where("usedBy", "==", uid)));
  const conversations = await docs(queries.conversations);
  result.myMessages = (
    await Promise.all(conversations.map(async (c) => rows(await docs(c.ref.collection("messages").where("from", "==", uid)))))
  ).flat();
  return result;
}

async function deleteAll(refs: DocumentReference[]) {
  for (let i = 0; i < refs.length; i += 400) {
    const batch = db().batch();
    refs.slice(i, i + 400).forEach((ref) => batch.delete(ref));
    await batch.commit();
  }
}

/**
 * Borra la cuenta y los datos personales: perfil, progreso, juego, comunidad (publicaciones,
 * comentarios, mensajes), llamadas, plan, avisos y certificados. Libera los horarios reservados.
 * Lo que queda: el registro de auditoría, los totales anónimos de uso y los códigos de plan
 * que canjeó, sin nombre ni correo.
 */
export async function deleteUserData(uid: string) {
  const queries = ownedQueries(uid);

  // Horarios que tenía reservados a futuro vuelven a quedar libres.
  for (const booking of await docs(queries.bookings)) {
    const d = booking.data();
    if (d.status === "booked" && d.startAt instanceof Timestamp && d.startAt.toMillis() > Date.now()) {
      await db().collection("slots").doc(d.slotId).update({ booked: FieldValue.increment(-1) }).catch(() => {});
    }
  }

  // Publicaciones y conversaciones, con todo lo que tienen adentro.
  for (const post of await docs(queries.posts)) await db().recursiveDelete(post.ref);
  for (const conversation of await docs(queries.conversations)) await db().recursiveDelete(conversation.ref);

  const refs: DocumentReference[] = [];
  for (const [name, query] of Object.entries(queries)) {
    if (name === "posts" || name === "conversations") continue;
    (await docs(query)).forEach((d) => refs.push(d.ref));
  }
  // Contadores contra el spam de esta persona.
  const limits = await db()
    .collection("rateLimits")
    .where(FieldPath.documentId(), ">=", `${uid}_`)
    .where(FieldPath.documentId(), "<", `${uid}_`)
    .get();
  limits.docs.forEach((d) => refs.push(d.ref));
  refs.push(...Object.values(singleDocs(uid)));
  await deleteAll(refs);

  // Los códigos que canjeó quedan como registro del pago, pero sin sus datos personales.
  for (const code of await docs(db().collection("planCodes").where("usedBy", "==", uid))) {
    await code.ref.update({ usedBy: FieldValue.delete(), usedByName: "—", usedByEmail: FieldValue.delete() });
  }

  await adminAuth().deleteUser(uid).catch((error: { code?: string }) => {
    if (error.code !== "auth/user-not-found") throw error;
  });
}
