import { existsSync } from "node:fs";
import { cert, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getFirestore } from "firebase-admin/firestore";

/** Conecta con el simulador, o con el proyecto real si se pasa --produccion. */
export function connect(production = process.argv.includes("--produccion")) {
  const envFile = production ? ".env.produccion.local" : ".env.local";
  if (!existsSync(envFile)) throw new Error(`Falta el archivo ${envFile}. Ver .env.example`);
  process.loadEnvFile(envFile);

  if (process.env.FIRESTORE_EMULATOR_HOST) {
    initializeApp({ projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID });
  } else {
    initializeApp({
      credential: cert({
        projectId: process.env.FIREBASE_PROJECT_ID,
        clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
        privateKey: process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, "\n"),
      }),
    });
  }
  return { auth: getAuth(), db: getFirestore() };
}
