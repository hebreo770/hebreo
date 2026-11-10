/** Avisa al servidor de un error del navegador (sin datos personales). Nunca falla. */
export function reportError(error: Error & { digest?: string }) {
  try {
    void fetch("/api/errores", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: String(error.message ?? error).slice(0, 500), digest: error.digest, path: window.location.pathname }),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Si ni siquiera se puede avisar, no hay nada más que hacer.
  }
}
