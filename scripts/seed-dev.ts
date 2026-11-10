// Crea cuentas de prueba SOLO en el simulador local. Se niega a correr contra un proyecto real.
import { FieldValue } from "firebase-admin/firestore";
import { loadA1, loadChallenges, loadMissions, loadPlans } from "./content/load";
import { connect } from "./lib";

const { auth, db } = connect(false);

if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID?.startsWith("demo-")) {
  throw new Error("La carga de datos de prueba solo funciona con el simulador.");
}

export const TEST_PASSWORD = "Prueba1234";
const accounts = [
  { email: "admin@prueba.local", displayName: "Admin de Prueba", role: "admin", locale: "es" },
  { email: "profesor@prueba.local", displayName: "Profe de Prueba", role: "teacher", locale: "es" },
  { email: "alumno@prueba.local", displayName: "Alumno de Prueba", role: "student", locale: "he" },
];

async function main() {
  for (const account of accounts) {
    const existing = await auth.getUserByEmail(account.email).catch(() => null);
    const user = existing ?? (await auth.createUser({ email: account.email, password: TEST_PASSWORD }));
    await db.collection("users").doc(user.uid).set({
      email: account.email,
      emailLower: account.email,
      displayName: account.displayName,
      nameLower: account.displayName.toLowerCase(),
      role: account.role,
      status: "active",
      locale: account.locale,
      createdAt: FieldValue.serverTimestamp(),
    });
  }
  await loadA1(db, { force: true });
  await loadMissions(db, { force: true });
  await loadChallenges(db);
  await loadPlans(db);
  console.log("Cuentas de prueba listas. Ver README.md, sección Probar en tu computadora.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
