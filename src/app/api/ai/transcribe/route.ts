import { FieldValue } from "firebase-admin/firestore";
import { NextResponse, type NextRequest } from "next/server";
import { sttEnabled, transcribe } from "@/modules/ai/speech";
import { reserve } from "@/modules/ai/usage";
import { getSessionUser } from "@/modules/auth/session";
import { entitlementsFor } from "@/modules/billing/repository";
import { listMissions, runsCol } from "@/modules/game/repository";
import { logError } from "@/modules/observability/logger";

const MAX_BYTES = 2 * 1024 * 1024; // unos 60 segundos de voz

/** Recibe la voz del alumno (WAV) y devuelve lo que se entendió. */
export async function POST(request: NextRequest) {
  if (!sttEnabled()) return NextResponse.json({ error: "game.micOff" }, { status: 503 });
  const user = await getSessionUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const runId = request.nextUrl.searchParams.get("runId") ?? "";
  const runRef = runsCol().doc(runId);
  const run = runId ? (await runRef.get()).data() : undefined;
  if (!run || run.uid !== user.uid || run.finishedAt) return NextResponse.json({ error: "game.runClosed" }, { status: 400 });

  const audio = Buffer.from(await request.arrayBuffer());
  if (audio.length < 1000 || audio.length > MAX_BYTES || audio.toString("ascii", 0, 4) !== "RIFF") {
    return NextResponse.json({ error: "game.micError" }, { status: 400 });
  }
  if (!(await reserve(user.uid, "voice", (await entitlementsFor(user)).limits.voicePerDay))) return NextResponse.json({ error: "game.voiceLimit" }, { status: 429 });

  // Las palabras de la misión ayudan a entender a quien recién empieza.
  const mission = (await listMissions()).find((m) => m.id === run.missionId);
  const vocabulary = [
    mission?.npc.name,
    ...(mission?.catalog ?? []).map((c) => c.name),
    ...(mission?.steps.flatMap((s) => s.keywords ?? []) ?? []),
  ].filter(Boolean);

  try {
    const result = await transcribe(audio, vocabulary.join(", "));
    await runRef.update({ lastVoice: { text: result.text, clarity: result.clarity, at: FieldValue.serverTimestamp() } });
    return NextResponse.json(result);
  } catch (error) {
    logError("ai.transcribe", error);
    return NextResponse.json({ error: "game.micError" }, { status: 502 });
  }
}
