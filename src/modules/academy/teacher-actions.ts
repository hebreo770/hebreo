"use server";

import { FieldValue } from "firebase-admin/firestore";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requestLocale, requireRole } from "@/modules/auth/session";
import { logError } from "@/modules/observability/logger";
import { getUser, writeAudit } from "@/modules/users/repository";
import type { ActionState } from "@/modules/users/actions";
import { accessCol, notesCol, progressCol, progressId } from "./repository";
import { refreshUserStats } from "./service";

async function requireTeacher() {
  return requireRole(await requestLocale(), ["teacher", "admin"]);
}

async function requireStudent(uid: string) {
  const student = await getUser(uid);
  return student && student.role === "student" ? student : null;
}

const overrideSchema = z.object({
  uid: z.string().min(1),
  weekId: z.string().min(1),
  value: z.enum(["unlocked", "locked", "auto"]),
});

/** Abrir o cerrar una semana para un alumno, por encima de las reglas automáticas. */
export async function setWeekOverrideAction(_: ActionState, form: FormData): Promise<ActionState> {
  const teacher = await requireTeacher();
  const parsed = overrideSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success || !(await requireStudent(parsed.data.uid))) return { status: "error", error: "common.error" };
  const { uid, weekId, value } = parsed.data;
  try {
    await accessCol()
      .doc(uid)
      .set({ weeks: { [weekId]: value === "auto" ? FieldValue.delete() : value } }, { merge: true });
    await writeAudit({ actorUid: teacher.uid, action: `week.${value}`, target: `${uid}:${weekId}` });
  } catch (error) {
    logError("teacher.setWeekOverride", error);
    return { status: "error", error: "common.error" };
  }
  revalidatePath("/[lang]/panel/profesor/alumno/[uid]", "page");
  return { status: "ok" };
}

const resetSchema = z.object({ uid: z.string().min(1), lessonId: z.string().min(1) });

/** Pide que el alumno repita una lección: vuelve a mirar el video y a rendir con intentos nuevos. */
export async function resetLessonAction(_: ActionState, form: FormData): Promise<ActionState> {
  const teacher = await requireTeacher();
  const parsed = resetSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success || !(await requireStudent(parsed.data.uid))) return { status: "error", error: "common.error" };
  const { uid, lessonId } = parsed.data;
  try {
    const ref = progressCol().doc(progressId(uid, lessonId));
    if ((await ref.get()).exists) {
      await ref.update({
        watchedSec: 0,
        positionSec: 0,
        videoDone: false,
        attempts: 0,
        passed: false,
        completedAt: null,
        openAttemptId: null,
        resetCount: FieldValue.increment(1),
        updatedAt: FieldValue.serverTimestamp(),
      });
      await refreshUserStats(uid);
    }
    await writeAudit({ actorUid: teacher.uid, action: "lesson.reset", target: `${uid}:${lessonId}` });
  } catch (error) {
    logError("teacher.resetLesson", error);
    return { status: "error", error: "common.error" };
  }
  revalidatePath("/[lang]/panel/profesor/alumno/[uid]", "page");
  return { status: "ok" };
}

const noteSchema = z.object({ uid: z.string().min(1), text: z.string().trim().min(1).max(2000) });

export async function addNoteAction(_: ActionState, form: FormData): Promise<ActionState> {
  const teacher = await requireTeacher();
  const parsed = noteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { status: "error", error: "teacher.noteError" };
  if (!(await requireStudent(parsed.data.uid))) return { status: "error", error: "common.error" };
  try {
    await notesCol().add({
      studentUid: parsed.data.uid,
      authorUid: teacher.uid,
      authorName: teacher.displayName,
      text: parsed.data.text,
      createdAt: FieldValue.serverTimestamp(),
    });
  } catch (error) {
    logError("teacher.addNote", error);
    return { status: "error", error: "common.error" };
  }
  revalidatePath("/[lang]/panel/profesor/alumno/[uid]", "page");
  return { status: "ok" };
}
