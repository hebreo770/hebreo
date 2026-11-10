import { NextResponse } from "next/server";
import { runDailyTasks } from "@/modules/notify/daily";

/**
 * Tareas diarias. Vercel Cron la llama una vez por día (ver vercel.json) con la clave CRON_SECRET.
 * Sin esa clave solo funciona con el simulador local (npm run avisos).
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  const authorized = secret ? request.headers.get("authorization") === `Bearer ${secret}` : !!process.env.FIRESTORE_EMULATOR_HOST;
  if (!authorized) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  return NextResponse.json(await runDailyTasks());
}
