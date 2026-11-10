// Prende la IA local: Ollama (conversación) y whisper (voz a texto) en tu PC.
// Piper (voz de los personajes) no necesita servidor: el sitio lo ejecuta en cada frase.
// Uso: npm run ia   (o npm run local:ia para prender todo junto)
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

try {
  process.loadEnvFile(".env.local");
} catch {
  // Sin .env.local se usan los valores por defecto.
}
const BASE = process.env.IA_LOCAL_DIR ?? "C:\\Users\\Chapo\\ia-local";
const ollama = join(process.env.LOCALAPPDATA ?? "", "Programs", "Ollama", "ollama.exe");
const whisperGpu = join(BASE, "whisper-cuda", "bin", "Release", "whisper-server.exe");
const whisperCpu = join(BASE, "whisper", "bin", "Release", "whisper-server.exe");
const whisperModel = join(BASE, "modelos-whisper", "ggml-large-v3-turbo-q5_0.bin");

async function up(url) {
  try {
    await fetch(url, { signal: AbortSignal.timeout(1500) });
    return true;
  } catch {
    return false;
  }
}

function start(file, args, name) {
  if (!existsSync(file)) {
    console.error(`[ia] No encuentro ${name} en ${file}`);
    return null;
  }
  const child = spawn(file, args, { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
  child.stderr.on("data", (chunk) => {
    const line = String(chunk);
    if (/error|failed/i.test(line)) process.stderr.write(`[${name}] ${line}`);
  });
  child.on("exit", (code) => console.log(`[ia] ${name} se cerró (código ${code}).`));
  return child;
}

const children = [];

if (await up("http://127.0.0.1:11434/api/version")) console.log("[ia] Ollama ya estaba prendido.");
else {
  children.push(start(ollama, ["serve"], "ollama"));
  console.log("[ia] Prendiendo Ollama...");
}

if (await up("http://127.0.0.1:8178/")) console.log("[ia] whisper ya estaba prendido.");
else {
  const gpu = existsSync(whisperGpu);
  children.push(
    start(gpu ? whisperGpu : whisperCpu, ["-m", whisperModel, "-l", "es", "-t", gpu ? "4" : "16", ...(gpu ? [] : ["-ac", "768", "-bo", "1", "-bs", "1"]), "--host", "127.0.0.1", "--port", "8178"], "whisper"),
  );
  console.log(`[ia] Prendiendo whisper (${gpu ? "placa de video" : "procesador"})...`);
}

// Precalentar el modelo de conversación para que la primera respuesta no tarde.
for (let i = 0; i < 30 && !(await up("http://127.0.0.1:11434/api/version")); i++) await new Promise((r) => setTimeout(r, 1000));
const model = process.env.OLLAMA_MODEL ?? "gemma3:12b";
await fetch("http://127.0.0.1:11434/api/generate", {
  method: "POST",
  body: JSON.stringify({ model, prompt: "Hola", stream: false, keep_alive: "60m", options: { num_predict: 1 } }),
}).then(
  () => console.log(`[ia] Modelo ${model} listo.`),
  () => console.error(`[ia] No pude cargar el modelo ${model}. ¿Está descargado? (ollama pull ${model})`),
);
console.log("[ia] IA local lista. Dejá esta ventana abierta; Ctrl + C para apagar.");

const stop = () => {
  children.forEach((child) => child?.kill());
  process.exit(0);
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
setInterval(() => {}, 1 << 30);
