// Convierte en administrador a una cuenta ya registrada.
// Uso: npm run admin:crear -- correo@ejemplo.com [--produccion]
import { connect } from "./lib";

const email = process.argv.slice(2).find((arg) => arg.includes("@"));
if (!email) {
  console.error("Indicá el correo: npm run admin:crear -- correo@ejemplo.com");
  process.exit(1);
}

const { auth, db } = connect();

async function main() {
  const user = await auth.getUserByEmail(email!);
  const ref = db.collection("users").doc(user.uid);
  if (!(await ref.get()).exists) {
    throw new Error("Esa cuenta todavía no ingresó a la plataforma. Registrala primero desde la web.");
  }
  await ref.update({ role: "admin" });
  console.log(`${email} ahora es administrador.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
