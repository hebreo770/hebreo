"use client";

import { useParams } from "next/navigation";
import { useEffect } from "react";
import { reportError } from "@/components/reportError";

// Se escribe aparte porque esta pantalla debe funcionar aunque falle la base de textos.
const TEXT = {
  he: { title: "הלכנו לאיבוד לרגע", body: "משהו השתבש. נסו שוב בעוד רגע.", retry: "ניסיון חוזר" },
  es: { title: "Nos perdimos un momento", body: "Algo salió mal. Probá de nuevo en un momento.", retry: "Reintentar" },
};

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  const { lang } = useParams<{ lang: string }>();
  const text = lang === "es" ? TEXT.es : TEXT.he;

  useEffect(() => {
    console.error(error);
    reportError(error);
  }, [error]);

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="font-display text-3xl">{text.title}</h1>
      <p className="text-ink-soft">{text.body}</p>
      <button type="button" onClick={reset} className="btn btn-primary">{text.retry}</button>
    </main>
  );
}
