import "server-only";
import { FieldValue, Timestamp, type DocumentSnapshot } from "firebase-admin/firestore";
import type { Bilingual } from "@/modules/academy/types";
import { computeCourseAccess } from "@/modules/academy/access";
import { getCourseTree, getProgressMap, getWeekOverrides } from "@/modules/academy/repository";
import { entitlementsFor } from "@/modules/billing/repository";
import { adminDb } from "@/modules/firebase/admin";
import { notify } from "@/modules/notify/service";
import { getUser } from "@/modules/users/repository";
import { isCertificateCode, newCertificateCode } from "./code";

export const certificatesCol = () => adminDb().collection("certificates");
const certificateId = (uid: string, courseId: string) => `${uid}_${courseId}`;

export interface Certificate {
  id: string;
  code: string;
  uid: string;
  studentName: string;
  courseId: string;
  courseTitle: Bilingual;
  level: string;
  average: number | null;
  issuedAt: string | null;
  status: "valid" | "revoked";
}

function toCertificate(snap: DocumentSnapshot): Certificate | null {
  const d = snap.data();
  if (!d) return null;
  return {
    id: snap.id,
    code: d.code,
    uid: d.uid,
    studentName: String(d.studentName ?? ""),
    courseId: d.courseId,
    courseTitle: d.courseTitle,
    level: String(d.level ?? ""),
    average: typeof d.average === "number" ? d.average : null,
    issuedAt: d.issuedAt instanceof Timestamp ? d.issuedAt.toDate().toISOString() : null,
    status: d.status === "revoked" ? "revoked" : "valid",
  };
}

export async function getCertificateByCode(code: string) {
  if (!isCertificateCode(code)) return null;
  const snap = await certificatesCol().where("code", "==", code).limit(1).get();
  return snap.docs[0] ? toCertificate(snap.docs[0]) : null;
}

export async function certificatesFor(uid: string) {
  const snap = await certificatesCol().where("uid", "==", uid).get();
  return snap.docs.map(toCertificate).filter((c): c is Certificate => c !== null);
}

export async function latestCertificates(limit = 30) {
  const snap = await certificatesCol().orderBy("issuedAt", "desc").limit(limit).get();
  return snap.docs.map(toCertificate).filter((c): c is Certificate => c !== null);
}

export type CertificateStatus = "issued" | "incomplete" | "plan" | "exists" | "ready" | "name";

/** Nombre completo para el certificado: letras, espacios, apóstrofos y guiones. */
export function checkCertificateName(raw: string): string | null {
  const name = raw.replace(/\s+/g, " ").trim();
  return name.length >= 3 && name.length <= 80 && /^[\p{L}][\p{L} '.-]*$/u.test(name) ? name : null;
}

/** ¿Puede emitirse el certificado? (curso completo y plan que lo incluye) */
export async function certificateStatus(uid: string, courseId: string) {
  const ref = certificatesCol().doc(certificateId(uid, courseId));
  if ((await ref.get()).exists) return { status: "exists" as const };
  const [user, tree, progress, overrides] = await Promise.all([getUser(uid), getCourseTree(courseId), getProgressMap(uid, courseId), getWeekOverrides(uid)]);
  if (!user || !tree) return { status: "incomplete" as const };
  // El curso tiene que estar completo de verdad: todas las semanas publicadas, sin límite de plan.
  const access = computeCourseAccess(tree, progress, overrides);
  if (access.totalLessons === 0 || access.completedLessons < access.totalLessons) return { status: "incomplete" as const };
  if (!(await entitlementsFor(user)).limits.certificates) return { status: "plan" as const };
  return { status: "ready" as const, ref, tree, access };
}

/** Avisa al alumno que ya puede emitir su certificado (cuando termina el curso). */
export async function notifyIfReady(uid: string, courseId: string) {
  const check = await certificateStatus(uid, courseId);
  if (check.status !== "ready") return;
  await notify(uid, "certificate_ready", { course_es: check.tree.course.title.es, course_he: check.tree.course.title.he }, `/panel/curso/${courseId}`);
}

/**
 * Emite el certificado con el nombre completo que confirmó el alumno.
 * Es idempotente: un certificado por alumno y curso, y el nombre no se cambia después.
 */
export async function issueCertificate(uid: string, courseId: string, rawName: string): Promise<CertificateStatus> {
  const name = checkCertificateName(rawName);
  if (!name) return "name";
  const check = await certificateStatus(uid, courseId);
  if (check.status !== "ready") return check.status;
  const { ref, tree, access } = check;

  const scores = access.weeks.flatMap((w) => w.lessons).map((l) => l.progress?.bestPercent).filter((v): v is number => typeof v === "number");
  const code = newCertificateCode();
  const created = await adminDb().runTransaction(async (tx) => {
    if ((await tx.get(ref)).exists) return false;
    tx.create(ref, {
      code,
      uid,
      studentName: name,
      courseId,
      courseTitle: tree.course.title,
      level: tree.course.level,
      average: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null,
      issuedAt: FieldValue.serverTimestamp(),
      status: "valid",
    });
    return true;
  });
  if (!created) return "exists";
  await notify(uid, "certificate_issued", { course_es: tree.course.title.es, course_he: tree.course.title.he }, `/certificado/${code}`);
  return "issued";
}
