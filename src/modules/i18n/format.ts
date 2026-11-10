export type Messages = Record<string, string>;

/** Completa los {marcadores} de un texto traducido. */
export function formatMessage(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in vars ? String(vars[name]) : match,
  );
}

/** Lista ordenada de los {marcadores} de un texto. */
export function placeholdersOf(text: string): string[] {
  return [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
}

/** Devuelve solo las traducciones de una sección, para no enviar todo al navegador. */
export function pickMessages(messages: Messages, ...prefixes: string[]): Messages {
  return Object.fromEntries(
    Object.entries(messages).filter(([key]) => prefixes.some((p) => key.startsWith(p))),
  );
}
