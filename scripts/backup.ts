// Copia de seguridad gratuita: guarda toda la base en archivos JSON dentro de backups/.
// Uso: npm run backup -- --produccion
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { connect } from "./lib";

const { db } = connect();

async function main() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const folder = join("backups", stamp);
  mkdirSync(folder, { recursive: true });

  for (const collection of await db.listCollections()) {
    const snapshot = await collection.get();
    const rows = snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
    writeFileSync(join(folder, `${collection.id}.json`), JSON.stringify(rows, null, 2));
    console.log(`${collection.id}: ${rows.length} documentos`);
  }
  console.log(`Copia guardada en ${folder}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
