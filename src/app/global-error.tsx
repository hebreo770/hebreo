"use client";

// Última red de seguridad si falla la estructura general de la página.
export default function GlobalError({ reset }: { reset: () => void }) {
  return (
    <html lang="he" dir="rtl">
      <body style={{ fontFamily: "system-ui", textAlign: "center", padding: "4rem 1rem" }}>
        <h1>משהו השתבש · Algo salió mal</h1>
        <button type="button" onClick={reset} style={{ padding: "0.75rem 1.5rem", marginTop: "1rem" }}>
          ניסיון חוזר · Reintentar
        </button>
      </body>
    </html>
  );
}
