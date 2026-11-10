"use server";

import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { requestLocale, requireRole } from "@/modules/auth/session";
import { writeAudit } from "@/modules/users/repository";
import { certificatesCol, issueIfComplete, type CertificateStatus } from "./service";

/** El alumno pide su certificado (por ejemplo, si cambió de plan después de terminar el curso). */
export async function claimCertificateAction(courseId: string): Promise<CertificateStatus> {
  const student = await requireRole(await requestLocale(), ["student"]);
  if (typeof courseId !== "string" || !courseId || courseId.includes("/")) return "incomplete";
  const result = await issueIfComplete(student.uid, courseId);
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
