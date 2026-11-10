"use server";

import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { requestLocale, requireRole } from "@/modules/auth/session";
import { writeAudit } from "@/modules/users/repository";
import { certificatesCol, issueCertificate, type CertificateStatus } from "./service";

/** El alumno emite su certificado con su nombre completo, que confirma en ese momento. */
export async function claimCertificateAction(courseId: string, name: string): Promise<CertificateStatus> {
  const student = await requireRole(await requestLocale(), ["student"]);
  if (typeof courseId !== "string" || !courseId || courseId.includes("/") || typeof name !== "string") return "incomplete";
  const result = await issueCertificate(student.uid, courseId, name);
  revalidatePath("/[lang]/panel", "layout");
  return result;
}

export async function revokeCertificateAction(form: FormData): Promise<void> {
  const admin = await requireRole(await requestLocale(), ["admin"]);
  const id = String(form.get("certificateId") ?? "");
  if (!id || id.includes("/")) return;
  await certificatesCol().doc(id).update({ status: "revoked", revokedBy: admin.uid, revokedAt: FieldValue.serverTimestamp() });
  await writeAudit({ actorUid: admin.uid, action: "certificate.revoke", target: id });
  revalidatePath("/[lang]/panel/admin/estadisticas", "page");
}
