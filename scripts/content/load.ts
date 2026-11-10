import type { Firestore } from "firebase-admin/firestore";
import { FieldValue } from "firebase-admin/firestore";
import { A1_COURSE, A1_LESSONS, A1_WEEKS } from "./a1";
import { MISSIONS } from "./missions";
import { PLANS } from "./plans";

/** Carga las misiones del juego. Con force las vuelve a escribir. */
export async function loadMissions(db: Firestore, { force = false } = {}) {
  let written = 0;
  for (const { id, ...mission } of MISSIONS) {
    const ref = db.collection("missions").doc(id);
    if (!force && (await ref.get()).exists) continue;
    await ref.set(mission);
    written += 1;
  }
  return written;
}

/** Planes iniciales. No pisa planes existentes: los precios y cambios del panel se respetan. */
export async function loadPlans(db: Firestore) {
  let written = 0;
  for (const { id, ...plan } of PLANS) {
    const ref = db.collection("plans").doc(id);
    if ((await ref.get()).exists) continue;
    await ref.set({ ...plan, createdAt: FieldValue.serverTimestamp() });
    written += 1;
  }
  return written;
}

/** Primer desafío de la comunidad, para que la plaza no arranque vacía. No pisa respuestas existentes. */
export const FIRST_CHALLENGE = {
  id: "presentate",
  title: { es: "Presentate", he: "הציגו את עצמכם" },
  prompt: {
    es: "Contá en dos o tres oraciones cómo te llamás, de dónde sos y por qué aprendés español.",
    he: "ספרו בשניים או שלושה משפטים איך קוראים לכם, מאיפה אתם ולמה אתם לומדים ספרדית.",
  },
  example: "Me llamo Dana, soy de Haifa y aprendo español porque quiero viajar a Argentina.",
};

export async function loadChallenges(db: Firestore) {
  const { id, ...challenge } = FIRST_CHALLENGE;
  const ref = db.collection("challenges").doc(id);
  if ((await ref.get()).exists) return false;
  await ref.set({ ...challenge, status: "active", answers: 0, createdBy: "sistema", createdAt: FieldValue.serverTimestamp() });
  return true;
}

/** Carga el curso A1 inicial. Si ya existe, no toca nada (para no pisar cambios del panel). */
export async function loadA1(db: Firestore, { force = false } = {}) {
  const courseRef = db.collection("courses").doc(A1_COURSE.id);
  if ((await courseRef.get()).exists && !force) return false;

  const { id, ...course } = A1_COURSE;
  const batch = db.batch();
  batch.set(courseRef, { ...course, createdAt: FieldValue.serverTimestamp() });
  for (const week of A1_WEEKS) {
    batch.set(courseRef.collection("weeks").doc(week.id), { title: week.title, order: week.order, status: "published" });
  }
  for (const lesson of A1_LESSONS) {
    const { id: lessonId, ...data } = lesson;
    batch.set(db.collection("lessons").doc(lessonId), {
      ...data,
      courseId: id,
      videoId: null,
      materials: [],
      status: "published",
    });
  }
  await batch.commit();
  return true;
}
