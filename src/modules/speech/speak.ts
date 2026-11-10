/** Lee un texto en español con la voz del navegador. Devuelve false si el dispositivo no puede. */
export function speakSpanish(text: string, rate = 0.85): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return false;
  const utterance = new SpeechSynthesisUtterance(text);
  const voices = window.speechSynthesis.getVoices();
  const voice =
    voices.find((v) => v.lang === "es-AR") ??
    voices.find((v) => v.lang === "es-419" || v.lang === "es-US") ??
    voices.find((v) => v.lang.startsWith("es"));
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang ?? "es-AR";
  utterance.rate = rate;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
  return true;
}
