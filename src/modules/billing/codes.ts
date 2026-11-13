/**
 * Códigos de canje de planes. El administrador los genera después de confirmar el pago
 * (por ejemplo, una transferencia coordinada por WhatsApp) y el alumno los canjea en Mi plan.
 *
 * Formato: XXXX-XXXX-XXXX con 12 caracteres sin letras que se confunden (0/O, 1/I).
 * 32^12 ≈ 10^18 combinaciones: imposibles de adivinar, y además el canje tiene un tope de intentos.
 */
const ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const LENGTH = 12;

export function newPlanCode(random: (n: number) => Uint8Array = (n) => crypto.getRandomValues(new Uint8Array(n))): string {
  // 256 es múltiplo de 32: cada carácter es igual de probable.
  const chars = Array.from(random(LENGTH), (b) => ALPHABET[b % ALPHABET.length]).join("");
  return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8)}`;
}

/**
 * Lo que escribe la persona → el código guardado, o null si no tiene la forma correcta.
 * Acepta minúsculas, espacios y guiones de más. 0, O, 1 e I no existen en el alfabeto:
 * se rechazan en vez de adivinar qué quiso escribir.
 */
export function normalizePlanCode(input: string): string | null {
  const compact = input.toUpperCase().replace(/[\s-]/g, "");
  if (compact.length !== LENGTH || [...compact].some((c) => !ALPHABET.includes(c))) return null;
  return `${compact.slice(0, 4)}-${compact.slice(4, 8)}-${compact.slice(8)}`;
}

/** Número de WhatsApp: solo dígitos, con código de país (8 a 15 dígitos). "" = sin número. */
export function normalizeWhatsapp(input: string): string | null {
  const digits = input.replace(/[\s()+.-]/g, "");
  if (digits === "") return "";
  return /^\d{8,15}$/.test(digits) ? digits : null;
}

/** Enlace que abre WhatsApp con el mensaje ya escrito. Sin número, WhatsApp deja elegir el contacto. */
export function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`;
}
