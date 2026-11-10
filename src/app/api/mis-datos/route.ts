import { NextResponse } from "next/server";
import { getSessionUser } from "@/modules/auth/session";
import { exportUserData } from "@/modules/users/data";

/** Descarga de todos los datos de la persona, en un archivo JSON. */
export async function GET() {
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const data = await exportUserData(user.uid);
  return new NextResponse(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="mis-datos.json"`,
      "Cache-Control": "no-store",
    },
  });
}
