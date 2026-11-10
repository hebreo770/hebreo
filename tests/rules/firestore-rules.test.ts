import { deleteApp, initializeApp } from "firebase/app";
import { connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc, terminate } from "firebase/firestore";
import { afterAll, describe, expect, it } from "vitest";

// Comprueba que ningún navegador pueda leer ni escribir la base directamente.
describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)("reglas de Firestore", () => {
  const app = initializeApp({ projectId: "demo-academia", apiKey: "demo-key" }, "reglas");
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8080);

  afterAll(async () => {
    await terminate(db);
    await deleteApp(app);
  });

  it("no permite leer usuarios", async () => {
    await expect(getDoc(doc(db, "users", "alguien"))).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("no permite darse rol de administrador", async () => {
    await expect(setDoc(doc(db, "users", "yo"), { role: "admin" })).rejects.toMatchObject({
      code: "permission-denied",
    });
  });
});
