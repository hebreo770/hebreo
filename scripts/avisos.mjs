// Ejecuta a mano las tareas diarias (recordatorios, planes por vencer, práctica) contra el sitio local.
// Uso: npm run avisos   (con el sitio prendido en http://localhost:3000)
const base = process.env.APP_URL ?? "http://localhost:3000";
const headers = process.env.CRON_SECRET ? { Authorization: `Bearer ${process.env.CRON_SECRET}` } : {};
const response = await fetch(`${base}/api/cron/diario`, { headers });
const body = await response.json().catch(() => ({}));
if (!response.ok) {
  console.error(`Error ${response.status}:`, body);
  process.exit(1);
}
console.log("Tareas diarias ejecutadas:", body);
console.log("Los correos de prueba quedan en la carpeta .media/outbox");
