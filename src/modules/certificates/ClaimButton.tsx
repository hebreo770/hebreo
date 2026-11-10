"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { claimCertificateAction } from "./actions";

/**
 * Emitir el certificado: el alumno confirma su nombre completo, que es el que va a figurar
 * y no se puede cambiar después.
 */
export function ClaimButton(props: { courseId: string; defaultName: string; labels: { name: string; help: string; submit: string; error: string; nameError: string } }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const name = String(new FormData(event.currentTarget).get("name") ?? "");
    const result = await claimCertificateAction(props.courseId, name);
    setPending(false);
    if (result === "issued" || result === "exists") router.refresh();
    else setError(result === "name" ? props.labels.nameError : props.labels.error);
  }

  return (
    <form onSubmit={submit} className="w-full space-y-2 sm:w-auto sm:min-w-80">
      <label htmlFor="certificate-name" className="block text-sm font-semibold">{props.labels.name}</label>
      <input id="certificate-name" name="name" defaultValue={props.defaultName} required minLength={3} maxLength={80} className="field-input text-ink" />
      <p className="text-xs text-paper/80">{props.labels.help}</p>
      {error && <p role="alert" className="text-sm font-medium text-sun">{error}</p>}
      <button type="submit" disabled={pending} className="btn bg-sun text-ink hover:bg-paper">{props.labels.submit}</button>
    </form>
  );
}
