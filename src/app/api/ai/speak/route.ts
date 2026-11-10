import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { synthesize, ttsEnabled } from "@/modules/ai/speech";
import { getSessionUser } from "@/modules/auth/session";
import { runsCol } from "@/modules/game/repository";
import { logError } from "@/modules/observability/logger";

const bodySchema = z.object({ runId: z.string().min(1).max(100), text: z.string().min(1).max(400) });

/** Voz del personaje. Solo lee frases que el personaje dijo de verdad en esa conversación. */
export async function POST(request: NextRequest) {
  if (!ttsEnabled()) return NextResponse.json({ error: "tts-off" }, { status: 503 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const run = (await runsCol().doc(parsed.data.runId).get()).data();
  const said = (run?.dialog ?? []).some((line: { from: string; text: string }) => line.from === "npc" && line.text === parsed.data.text);
  if (!run || run.uid !== user.uid || !said) return NextResponse.json({ error: "forbidden" }, { status: 403 });

  try {
    const audio = await synthesize(parsed.data.text);
    return new NextResponse(new Uint8Array(audio), {
      headers: { "content-type": "audio/wav", "cache-control": "private, max-age=3600" },
    });
  } catch (error) {
    logError("ai.speak", error);
    return NextResponse.json({ error: "tts-failed" }, { status: 502 });
  }
}
