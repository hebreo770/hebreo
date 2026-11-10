import type { CatalogItem, ErrorType, Mission, MissionStep, NpcMessage, Tip } from "./types";

/**
 * Motor de conversación por reglas. Decide si el alumno cumplió el objetivo del paso,
 * clasifica el error y arma una respuesta natural del personaje. En la Etapa 4 la IA
 * reemplaza la parte de conversar, pero estas reglas siguen siendo la red de seguridad.
 */

export interface RunContext {
  name?: string;
  origin?: string;
  items: string[];
}

export interface TurnResult {
  advanced: boolean;
  reply: NpcMessage;
  tip: Tip | null;
  errorType: ErrorType;
  /** Muestra la ayuda sola después de dos intentos sin éxito. */
  autoHint: boolean;
  context: RunContext;
}

const HEBREW = /[֐-׿]/;

export function simplify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[¿?¡!.,;:"'«»()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const hasWord = (text: string, phrase: string) => ` ${text} `.includes(` ${simplify(phrase)} `);
const capitalize = (s: string) => s.replace(/(^|\s)\p{L}/gu, (m) => m.toUpperCase());

// ---------- Correcciones amables ----------

const CONJUGATE: Record<string, string> = {
  querer: "quiero",
  necesitar: "necesito",
  tener: "tengo",
  comprar: "compro",
  ser: "soy",
  estar: "estoy",
  vivir: "vivo",
  llamar: "me llamo",
  hablar: "hablo",
  pagar: "pago",
};

export function grammarTip(raw: string): Tip | null {
  const text = simplify(raw);
  const infinitive = /\byo (querer|necesitar|tener|comprar|ser|estar|vivir|llamar|hablar|pagar)\b/.exec(text);
  if (infinitive) {
    const fixed = CONJUGATE[infinitive[1]];
    return {
      es: `Después de «yo» el verbo cambia: decimos «${fixed}», no «yo ${infinitive[1]}».`,
      he: `אחרי yo הפועל משתנה: אומרים «${fixed}» ולא «yo ${infinitive[1]}».`,
    };
  }
  if (/\b(soy|es|sos) (\d+|[a-z]+) anos\b/.test(text)) {
    return {
      es: "Para la edad usamos «tener»: «tengo 25 años».",
      he: "לגיל משתמשים בפועל tener: «tengo 25 años».",
    };
  }
  if (/\byo es\b/.test(text)) return { es: "Decimos «yo soy», no «yo es».", he: "אומרים «yo soy» ולא «yo es»." };
  if (/\bmi llamo\b/.test(text)) return { es: "Se dice «me llamo», con e.", he: "אומרים «me llamo», עם e." };
  return null;
}

// ---------- Detección por tipo de paso ----------

const GREETINGS = new Set(["hola", "buenas", "buen", "buenos", "dia", "dias", "tardes", "noches"]);

/** Palabras que nunca son un nombre (evita que «Bien, gracias» se tome como «Gracias»). */
const NAME_STOP = new Set([
  "de", "el", "la", "un", "una", "muy", "bien", "mal", "hola", "si", "no", "yo", "gracias", "todo", "buenas",
  "buen", "buenos", "dia", "dias", "tardes", "noches", "que", "como", "vos", "y", "tu", "chau", "ok", "dale",
  "perdon", "nada", "mas", "estoy", "soy", "llamo", "aca", "aqui", "nuevo", "nueva", "persona",
]);

export function extractName(raw: string): { name: string | null; natural: boolean } {
  const text = simplify(raw);
  const match = /\b(?:me llamo|mi nombre es|soy)\s+(?!de\b)([a-zñ]+(?:\s+[a-zñ]+)?)/.exec(text);
  if (match) {
    const words = match[1].split(" ").filter((w) => !NAME_STOP.has(w));
    if (words.length) return { name: capitalize(words.join(" ")), natural: true };
  }
  // Una sola palabra (sin contar saludos) que no sea una palabra común: probablemente es el nombre.
  const words = text.split(" ").filter((w) => w && !GREETINGS.has(w));
  if (words.length === 1 && words[0].length >= 2 && !NAME_STOP.has(words[0])) return { name: capitalize(words[0]), natural: false };
  return { name: null, natural: false };
}

const PLACES = ["israel", "tel aviv", "jerusalen", "haifa", "eilat", "beer sheva", "netanya", "argentina", "buenos aires", "espana", "mexico", "estados unidos", "rusia", "francia", "ucrania"];

export function extractOrigin(raw: string): { origin: string | null; natural: boolean } {
  const text = simplify(raw);
  const match = /\b(?:soy de|vengo de|naci en|soy del|de)\s+([a-zñ]+(?:\s+[a-zñ]+){0,2})/.exec(text);
  if (match) {
    // Se corta en "pero", "y", etc.: «Nací en Haifa pero vivo en Tel Aviv» → Haifa.
    const place = match[1].split(/\s+(?:pero|y|aunque|ahora|ya|que|e)\b/)[0];
    return { origin: capitalize(place), natural: /\b(soy|vengo|naci)\b/.test(text) };
  }
  const known = PLACES.find((p) => hasWord(text, p));
  return known ? { origin: capitalize(known), natural: false } : { origin: null, natural: false };
}

export function findItems(raw: string, catalog: CatalogItem[]): string[] {
  const text = simplify(raw);
  return catalog.filter((item) => item.words.some((w) => hasWord(text, w))).map((item) => item.name);
}

/** Pide algo que el supermercado no tiene: error de vocabulario. */
export function unknownRequest(raw: string, catalog: CatalogItem[]): string | null {
  const text = simplify(raw);
  const match = /\b(?:quiero|necesito|me das|dame|quisiera|busco)\s+(?:(?:un|una|unos|unas|el|la|los|las|de)\s+)?([a-zñ]{3,})/.exec(text);
  if (!match) return null;
  const word = match[1];
  const known = catalog.some((item) => item.words.some((w) => simplify(w) === word));
  return known || ["comprar", "algo", "pagar", "nada"].includes(word) ? null : word;
}

const NO_MORE = ["no", "nada", "nada mas", "eso es todo", "es todo", "esta bien", "listo", "nada mas gracias", "no gracias"];
const POLITE_VERB = /\b(quiero|necesito|me das|dame|quisiera|me podes dar|me da|busco)\b/;

export function joinItems(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} y ${items.at(-1)}`;
}

export function totalFor(items: string[], catalog: CatalogItem[]): string {
  const sum = items.reduce((acc, name) => acc + (catalog.find((c) => c.name === name)?.price ?? 0), 0);
  return new Intl.NumberFormat("es-AR").format(sum);
}

function fill(template: string, ctx: RunContext, catalog: CatalogItem[]): string {
  return template
    .replaceAll("{name}", ctx.name ?? "")
    .replaceAll("{origin}", ctx.origin ?? "")
    .replaceAll("{items}", joinItems(ctx.items))
    .replaceAll("{total}", totalFor(ctx.items, catalog));
}

/**
 * Evalúa un mensaje del alumno para el paso actual.
 * `attempts` son los intentos fallidos previos en este paso.
 */
export function evaluateTurn(mission: Mission, step: MissionStep, raw: string, context: RunContext, attempts: number): TurnResult {
  const catalog = mission.catalog ?? [];
  const text = simplify(raw);
  const ctx: RunContext = { ...context, items: [...context.items] };
  const retry = (errorType: ErrorType, tip: Tip | null = null, reply?: NpcMessage): TurnResult => ({
    advanced: false,
    reply: reply ?? { text: fill(step.retry, ctx, catalog), he: fill(step.retryHe, ctx, catalog) },
    tip,
    errorType,
    autoHint: attempts + 1 >= 2,
    context: ctx,
  });

  if (HEBREW.test(raw) && !/[a-zA-Z]{2,}/.test(raw)) {
    return retry("language", null, {
      text: "Perdón, no hablo hebreo. ¿Me lo decís en español?",
      he: "סליחה, אני לא מדבר/ת עברית. אפשר להגיד את זה בספרדית?",
    });
  }

  const grammar = grammarTip(raw);
  let advanced = false;
  let natural = true;
  let vocabulary: string | null = null;

  switch (step.kind) {
    case "name": {
      const found = extractName(raw);
      if (found.name) {
        ctx.name = found.name;
        advanced = true;
        natural = found.natural;
      }
      break;
    }
    case "origin": {
      const found = extractOrigin(raw);
      if (found.origin) {
        ctx.origin = found.origin;
        advanced = true;
        natural = found.natural;
      }
      break;
    }
    case "keywords":
      advanced = (step.keywords ?? []).some((k) => hasWord(text, k));
      break;
    case "items": {
      const items = findItems(raw, catalog);
      if (items.length) {
        ctx.items = items;
        advanced = true;
        natural = POLITE_VERB.test(text) || hasWord(text, "por favor");
      } else vocabulary = unknownRequest(raw, catalog);
      break;
    }
    case "more": {
      const extra = findItems(raw, catalog).filter((i) => !ctx.items.includes(i));
      if (extra.length) {
        ctx.items.push(...extra);
        advanced = true;
      } else if (NO_MORE.some((p) => hasWord(text, p))) advanced = true;
      else vocabulary = unknownRequest(raw, catalog);
      break;
    }
  }

  if (vocabulary) {
    const available = joinItems(catalog.slice(0, 6).map((c) => c.name));
    // La respuesta del personaje ya explica qué hay: no hace falta un tip aparte.
    return retry(
      "vocabulary",
      null,
      { text: `Mmm, no tenemos ${vocabulary}. Tenemos ${available}.`, he: `ממ, אין לנו ${vocabulary}. יש לנו ${available}.` },
    );
  }

  if (!advanced) return retry(grammar ? "grammar" : "comprehension", grammar);

  let tip = grammar;
  let errorType: ErrorType = grammar ? "grammar" : "ok";
  if (!grammar && !natural) {
    errorType = "unnatural";
    tip = { es: `Se entiende. Más natural: «${step.hint.example}»`, he: `מובן. יותר טבעי: «${step.hint.example}»` };
  }

  const added = step.kind === "more" && ctx.items.length > context.items.length
    ? ctx.items.filter((i) => !context.items.includes(i))
    : [];
  const nothingAdded = step.kind === "more" && !added.length;
  const prefix = added.length ? `Perfecto, agrego ${joinItems(added)}. ` : nothingAdded ? "Bueno. " : "";
  const prefixHe = added.length ? `מצוין, אני מוסיפ/ה ${joinItems(added)}. ` : nothingAdded ? "טוב. " : "";

  return {
    advanced: true,
    reply: { text: prefix + fill(step.success, ctx, catalog), he: prefixHe + fill(step.successHe, ctx, catalog) },
    tip,
    errorType,
    autoHint: false,
    context: ctx,
  };
}

/** Puntaje: cada paso logrado al primer intento y sin ayuda vale 1; si no, medio punto. */
export function missionScore(firstTry: boolean[]): number {
  if (firstTry.length === 0) return 0;
  const points = firstTry.reduce((sum, ok) => sum + (ok ? 1 : 0.5), 0);
  return Math.round((points / firstTry.length) * 100);
}
