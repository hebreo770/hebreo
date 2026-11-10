import "server-only";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

/**
 * Voz: whisper.cpp entiende lo que dice el alumno; Piper le da voz al personaje.
 * Los dos corren en tu PC. Sin ellos, el juego sigue andando por escrito
 * y con la voz del navegador.
 */

export const sttEnabled = () => process.env.STT_PROVIDER === "whisper";
export const ttsEnabled = () => process.env.TTS_PROVIDER === "piper";

export interface Transcript {
  text: string;
  /** 0 a 1: qué tan seguro está el sistema de lo que entendió. No mide el acento. */
  clarity: number | null;
}

interface WhisperWord {
  word: string;
  probability?: number;
}

export async function transcribe(wav: Buffer, prompt: string): Promise<Transcript> {
  const form = new FormData();
  form.append("file", new Blob([new Uint8Array(wav)], { type: "audio/wav" }), "voz.wav");
  form.append("response_format", "verbose_json");
  form.append("language", "es");
  if (prompt) form.append("prompt", prompt);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(`${process.env.WHISPER_URL ?? "http://127.0.0.1:8178"}/inference`, {
      method: "POST",
      body: form,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`whisper respondió ${response.status}`);
    const data = (await response.json()) as {
      text?: string;
      segments?: { words?: WhisperWord[]; avg_logprob?: number }[];
    };
    const words = (data.segments ?? []).flatMap((s) => s.words ?? []).filter((w) => /\p{L}/u.test(w.word));
    const probabilities = words.map((w) => w.probability).filter((p): p is number => typeof p === "number");
    const clarity = probabilities.length ? probabilities.reduce((a, b) => a + b, 0) / probabilities.length : null;
    return { text: (data.text ?? "").replace(/\s+/g, " ").trim(), clarity };
  } finally {
    clearTimeout(timer);
  }
}

const TTS_DIR = join(".media", "tts");

/** Genera (o reutiliza) el audio de una frase del personaje. */
export async function synthesize(text: string): Promise<Buffer> {
  const voice = process.env.PIPER_VOICE ?? "";
  const hash = createHash("sha1").update(`${voice}:${text}`).digest("hex");
  const file = join(TTS_DIR, `${hash}.wav`);
  const cached = await readFile(file).catch(() => null);
  if (cached) return cached;

  await mkdir(TTS_DIR, { recursive: true });
  await new Promise<void>((resolve, reject) => {
    // Piper solo existe en la PC: que la publicación no intente empaquetar el proyecto entero por esta línea.
    const child = spawn(/*turbopackIgnore: true*/ process.env.PIPER_EXE ?? "piper", ["--model", voice, "--output_file", file], { windowsHide: true });
    const timer = setTimeout(() => child.kill(), 15_000);
    child.on("error", reject);
    child.on("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`piper terminó con código ${code}`));
    });
    child.stdin.end(text, "utf8");
  });
  const audio = await readFile(file);
  await writeFile(file, audio);
  return audio;
}
