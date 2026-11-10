/**
 * Conector de IA intercambiable. Hoy: Ollama en tu PC (gratis).
 * Mañana: un proveedor en la nube, cambiando solo AI_PROVIDER y este archivo.
 */

export interface LlmMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface LlmResult {
  text: string;
  inputTokens: number;
  outputTokens: number;
  ms: number;
  model: string;
}

export type LlmCall = (messages: LlmMessage[], schema: object) => Promise<LlmResult>;

export function aiProvider(): "ollama" | "off" {
  return process.env.AI_PROVIDER === "ollama" ? "ollama" : "off";
}

const TIMEOUT_MS = Number(process.env.AI_TIMEOUT_MS ?? 20_000);

/** Pide una respuesta en formato JSON que respete el esquema dado. */
export const ollamaChat: LlmCall = async (messages, schema) => {
  const model = process.env.OLLAMA_MODEL ?? "gemma3:12b";
  const started = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${process.env.OLLAMA_URL ?? "http://127.0.0.1:11434"}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        messages,
        format: schema,
        stream: false,
        think: false,
        keep_alive: "30m",
        options: { temperature: 0.5, num_predict: 400 },
      }),
    });
    if (!response.ok) throw new Error(`Ollama respondió ${response.status}`);
    const data = (await response.json()) as {
      message?: { content?: string };
      prompt_eval_count?: number;
      eval_count?: number;
    };
    return {
      text: data.message?.content ?? "",
      inputTokens: data.prompt_eval_count ?? 0,
      outputTokens: data.eval_count ?? 0,
      ms: Date.now() - started,
      model,
    };
  } finally {
    clearTimeout(timer);
  }
};

export function llmFor(provider = aiProvider()): LlmCall | null {
  return provider === "ollama" ? ollamaChat : null;
}
