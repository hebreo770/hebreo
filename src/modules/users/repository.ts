import "server-only";
import { FieldValue, Timestamp, type DocumentSnapshot, type Query } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "@/modules/firebase/admin";
import { hasLocale, DEFAULT_LOCALE, type Locale } from "@/modules/i18n/config";
import { isRole, type Role } from "@/modules/auth/roles";

export type UserStatus = "active" | "blocked";

export interface AppUser {
  uid: string;
  email: string;
  displayName: string;
  role: Role;
  status: UserStatus;
  locale: Locale;
  /** El correo fue verificado con el enlace que le mandamos. */
  emailVerified: boolean;
  createdAt: string | null;
  /** Resumen de aprendizaje que se actualiza al terminar videos y evaluaciones. */
  stats: { completedLessons: number; quizAverage: number | null; lastActivityAt: string | null } | null;
}

const LIST_LIMIT = 50;
const users = () => adminDb().collection("users");
const ALREADY_EXISTS = 6;

function toUser(snap: DocumentSnapshot): AppUser | null {
  const data = snap.data();
  if (!data || !isRole(data.role)) return null;
  return {
    uid: snap.id,
    email: data.email,
    displayName: data.displayName,
    role: data.role,
    status: data.status === "blocked" ? "blocked" : "active",
    locale: hasLocale(data.locale) ? data.locale : DEFAULT_LOCALE,
    emailVerified: data.emailVerified === true,
    createdAt: data.createdAt instanceof Timestamp ? data.createdAt.toDate().toISOString() : null,
    stats: data.stats
      ? {
          completedLessons: data.stats.completedLessons ?? 0,
          quizAverage: data.stats.quizAverage ?? null,
          lastActivityAt:
            data.stats.lastActivityAt instanceof Timestamp ? data.stats.lastActivityAt.toDate().toISOString() : null,
        }
      : null,
  };
}

export async function getUser(uid: string): Promise<AppUser | null> {
  return toUser(await users().doc(uid).get());
}

/** Crea el perfil la primera vez que alguien ingresa. Toda cuenta nueva empieza como alumno. */
export async function ensureUser(input: {
  uid: string;
  email: string;
  displayName: string;
  locale: Locale;
  /** Versión de términos y privacidad aceptada al registrarse. */
  acceptedTerms?: string;
  emailVerified?: boolean;
}): Promise<{ user: AppUser; created: boolean }> {
  const ref = users().doc(input.uid);
  let created = false;
  try {
    await ref.create({
      ...(input.acceptedTerms ? { termsVersion: input.acceptedTerms, termsAcceptedAt: FieldValue.serverTimestamp() } : {}),
      email: input.email,
      emailLower: input.email.toLowerCase(),
      displayName: input.displayName,
      nameLower: input.displayName.toLowerCase(),
      role: "student" satisfies Role,
      status: "active" satisfies UserStatus,
      locale: input.locale,
      emailVerified: input.emailVerified === true,
      createdAt: FieldValue.serverTimestamp(),
    });
    created = true;
  } catch (error) {
    if ((error as { code?: number }).code !== ALREADY_EXISTS) throw error;
  }
  let user = toUser(await ref.get());
  if (!user) throw new Error("Perfil de usuario inválido");
  // Si verificó el correo desde la última vez, se actualiza.
  if (input.emailVerified !== undefined && input.emailVerified !== user.emailVerified) {
    await ref.update({ emailVerified: input.emailVerified });
    user = { ...user, emailVerified: input.emailVerified };
  }
  return { user, created };
}

/** Sincroniza la verificación del correo con Firebase (por ejemplo, después de tocar el enlace). */
export async function syncEmailVerified(user: AppUser): Promise<boolean> {
  if (user.emailVerified) return true;
  const verified = (await adminAuth().getUser(user.uid)).emailVerified;
  if (verified) await users().doc(user.uid).update({ emailVerified: true });
  return verified;
}

export async function updateProfile(uid: string, changes: { displayName: string; locale: Locale }) {
  await users().doc(uid).update({
    displayName: changes.displayName,
    nameLower: changes.displayName.toLowerCase(),
    locale: changes.locale,
  });
}

export async function listUsers(filters: { search?: string; role?: Role }): Promise<AppUser[]> {
  const base: Query = filters.role ? users().where("role", "==", filters.role) : users();
  const search = filters.search?.trim().toLowerCase();

  let docs: DocumentSnapshot[];
  if (search) {
    const byPrefix = (field: string) =>
      base.where(field, ">=", search).where(field, "<", `${search}`).limit(LIST_LIMIT).get();
    const [byEmail, byName] = await Promise.all([byPrefix("emailLower"), byPrefix("nameLower")]);
    const unique = new Map([...byEmail.docs, ...byName.docs].map((doc) => [doc.id, doc]));
    docs = [...unique.values()].slice(0, LIST_LIMIT);
  } else {
    docs = (await base.orderBy("createdAt", "desc").limit(LIST_LIMIT).get()).docs;
  }
  return docs.map(toUser).filter((user): user is AppUser => user !== null);
}

export async function countUsers(): Promise<Record<Role | "total", number>> {
  const count = (query: Query) => query.count().get().then((r) => r.data().count);
  const [student, teacher, admin] = await Promise.all([
    count(users().where("role", "==", "student")),
    count(users().where("role", "==", "teacher")),
    count(users().where("role", "==", "admin")),
  ]);
  return { student, teacher, admin, total: student + teacher + admin };
}

export async function setUserRole(uid: string, role: Role) {
  await users().doc(uid).update({ role });
}

export async function setUserBlocked(uid: string, blocked: boolean) {
  await adminAuth().updateUser(uid, { disabled: blocked });
  if (blocked) await adminAuth().revokeRefreshTokens(uid);
  await users().doc(uid).update({ status: blocked ? "blocked" : "active" });
}

export async function writeAudit(entry: {
  actorUid: string;
  action: string;
  target: string;
  detail?: string;
}) {
  await adminDb().collection("auditLog").add({ ...entry, at: FieldValue.serverTimestamp() });
}

export async function latestErrors(limit = 5) {
  const snap = await adminDb().collection("errorLogs").orderBy("at", "desc").limit(limit).get();
  return snap.docs.map((doc) => {
    const data = doc.data();
    return {
      id: doc.id,
      scope: String(data.scope),
      message: String(data.message),
      at: data.at instanceof Timestamp ? data.at.toDate().toISOString() : null,
    };
  });
}
