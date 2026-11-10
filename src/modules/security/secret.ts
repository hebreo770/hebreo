/**
 * Clave para firmar cosas del servidor (códigos de las evaluaciones, archivos locales).
 * En el sitio publicado es obligatoria (APP_SECRET); solo con el simulador hay una de prueba.
 */
export function appSecret(): string {
  const secret = process.env.APP_SECRET || process.env.MEDIA_SIGNING_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (process.env.FIRESTORE_EMULATOR_HOST) return "solo-para-pruebas-locales";
  throw new Error("Falta APP_SECRET (al menos 16 caracteres)");
}
