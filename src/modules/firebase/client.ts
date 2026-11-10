import { getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, inMemoryPersistence, initializeAuth, type Auth } from "firebase/auth";

export const usingEmulators = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";
export const firebaseProjectId = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ?? "";
export const AUTH_EMULATOR_URL = "http://127.0.0.1:9099";

let auth: Auth | undefined;

/**
 * El navegador solo usa Firebase para comprobar la contraseña. La sesión real vive
 * en una cookie protegida del servidor, por eso acá no se guarda nada en el dispositivo.
 */
export function clientAuth(): Auth {
  if (auth) return auth;
  const app =
    getApps()[0] ??
    initializeApp({
      apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
      authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      projectId: firebaseProjectId,
      appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    });
  auth = initializeAuth(app, { persistence: inMemoryPersistence });
  if (usingEmulators) connectAuthEmulator(auth, AUTH_EMULATOR_URL, { disableWarnings: true });
  return auth;
}
