"use client";

import {
  confirmPasswordReset,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  type User,
} from "firebase/auth";
import Link from "next/link";
import { useState, type FormEvent, type ReactNode } from "react";
import { AUTH_EMULATOR_URL, clientAuth, firebaseProjectId, usingEmulators } from "@/modules/firebase/client";
import { LOCALES, LOCALE_META, type Locale } from "@/modules/i18n/config";
import type { Messages } from "@/modules/i18n/format";
import { LEGAL_VERSION } from "@/modules/legal/version";

interface FormProps {
  locale: Locale;
  messages: Messages;
}

const ERROR_KEYS: Record<string, string> = {
  "auth/invalid-credential": "auth.errorInvalid",
  "auth/user-not-found": "auth.errorInvalid",
  "auth/wrong-password": "auth.errorInvalid",
  "auth/email-already-in-use": "auth.errorEmailInUse",
  "auth/invalid-email": "auth.errorEmailFormat",
  "auth/weak-password": "auth.errorWeakPassword",
  "auth/too-many-requests": "auth.errorTooMany",
  "auth/user-disabled": "auth.errorBlocked",
  "auth/network-request-failed": "auth.errorNetwork",
  "app/blocked": "auth.errorBlocked",
};

function errorKey(error: unknown): string {
  const code = (error as { code?: string }).code ?? "";
  return ERROR_KEYS[code] ?? "auth.errorGeneric";
}

/** Crea la sesión del servidor y devuelve a dónde debe ir el usuario. */
async function openSession(
  user: User,
  extra: { displayName?: string; locale?: Locale; next?: string; acceptedTerms?: string },
): Promise<string> {
  const idToken = await user.getIdToken();
  const response = await fetch("/api/session", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ idToken, ...extra }),
  });
  await signOut(clientAuth()).catch(() => {});
  if (response.status === 403) throw Object.assign(new Error("blocked"), { code: "app/blocked" });
  if (!response.ok) throw Object.assign(new Error("session"), { code: "app/session" });
  return ((await response.json()) as { redirectTo: string }).redirectTo;
}

function Field(props: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  hint?: string;
  ltr?: boolean;
}) {
  return (
    <div>
      <label htmlFor={props.name} className="field-label">{props.label}</label>
      <input
        id={props.name}
        name={props.name}
        type={props.type ?? "text"}
        autoComplete={props.autoComplete}
        dir={props.ltr ? "ltr" : undefined}
        required
        className="field-input"
      />
      {props.hint && <p className="mt-1 text-sm text-ink-soft">{props.hint}</p>}
    </div>
  );
}

function FormShell(props: {
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  error: string | null;
  busy: boolean;
  busyLabel: string;
  submitLabel: string;
  children: ReactNode;
}) {
  return (
    <form onSubmit={props.onSubmit} noValidate className="space-y-4">
      {props.children}
      {props.error && (
        <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{props.error}</p>
      )}
      <button type="submit" disabled={props.busy} className="btn btn-primary w-full">
        {props.busy ? props.busyLabel : props.submitLabel}
      </button>
    </form>
  );
}

export function SignupForm({ locale, messages: m }: FormProps) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const displayName = String(data.get("name")).trim();
    const email = String(data.get("email")).trim();
    const password = String(data.get("password"));
    const preferred = data.get("locale") as Locale;

    if (displayName.length < 2) return setError(m["auth.errorNameRequired"]);
    if (password.length < 8) return setError(m["auth.errorWeakPassword"]);
    if (data.get("terms") !== "on") return setError(m["auth.errorTerms"]);

    setBusy(true);
    setError(null);
    try {
      const auth = clientAuth();
      const credential = await createUserWithEmailAndPassword(auth, email, password);
      window.location.assign(await openSession(credential.user, { displayName, locale: preferred, acceptedTerms: LEGAL_VERSION }));
    } catch (failure) {
      setError(m[errorKey(failure)]);
      setBusy(false);
    }
  }

  return (
    <FormShell onSubmit={submit} error={error} busy={busy} busyLabel={m["auth.working"]} submitLabel={m["auth.signupSubmit"]}>
      <Field label={m["auth.name"]} name="name" autoComplete="name" />
      <Field label={m["auth.email"]} name="email" type="email" autoComplete="email" ltr />
      <Field label={m["auth.password"]} name="password" type="password" autoComplete="new-password" hint={m["auth.passwordHint"]} ltr />
      <fieldset>
        <legend className="field-label">{m["auth.preferredLanguage"]}</legend>
        <div className="grid grid-cols-2 gap-2">
          {LOCALES.map((option) => (
            <label key={option} className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border-2 border-line bg-white font-semibold has-checked:border-sea has-checked:bg-sea/10">
              <input type="radio" name="locale" value={option} defaultChecked={option === locale} className="accent-sea" />
              {LOCALE_META[option].label}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" name="terms" required className="mt-0.5 size-5 shrink-0 accent-sea" />
        <span>
          {m["auth.acceptTermsBefore"]}{" "}
          <a href={`/${locale}/terminos`} target="_blank" className="font-semibold text-sea underline underline-offset-2">{m["auth.terms"]}</a>{" "}
          {m["auth.acceptTermsAnd"]}{" "}
          <a href={`/${locale}/privacidad`} target="_blank" className="font-semibold text-sea underline underline-offset-2">{m["auth.privacy"]}</a>.
        </span>
      </label>
    </FormShell>
  );
}

export function LoginForm({ locale, messages: m, next }: FormProps & { next?: string }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setError(null);
    try {
      const credential = await signInWithEmailAndPassword(
        clientAuth(),
        String(data.get("email")).trim(),
        String(data.get("password")),
      );
      window.location.assign(await openSession(credential.user, { locale, next }));
    } catch (failure) {
      setError(m[errorKey(failure)]);
      setBusy(false);
    }
  }

  return (
    <FormShell onSubmit={submit} error={error} busy={busy} busyLabel={m["auth.working"]} submitLabel={m["auth.loginSubmit"]}>
      <Field label={m["auth.email"]} name="email" type="email" autoComplete="email" ltr />
      <Field label={m["auth.password"]} name="password" type="password" autoComplete="current-password" ltr />
      <p className="text-sm">
        <Link href={`/${locale}/recuperar`} className="font-semibold text-sea underline underline-offset-4">{m["auth.forgot"]}</Link>
      </p>
    </FormShell>
  );
}

/** En modo de prueba no se envían correos: el simulador guarda el enlace y lo mostramos acá. */
async function findEmulatorResetLink(email: string, locale: Locale): Promise<string | null> {
  const response = await fetch(`${AUTH_EMULATOR_URL}/emulator/v1/projects/${firebaseProjectId}/oobCodes`);
  const { oobCodes } = (await response.json()) as {
    oobCodes: { email: string; requestType: string; oobCode: string }[];
  };
  const match = oobCodes.filter((c) => c.email === email && c.requestType === "PASSWORD_RESET").at(-1);
  return match ? `/${locale}/nueva-clave?oobCode=${encodeURIComponent(match.oobCode)}` : null;
}

export function ForgotForm({ locale, messages: m }: FormProps) {
  const [sent, setSent] = useState(false);
  const [devLink, setDevLink] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email")).trim();
    setBusy(true);
    setError(null);
    try {
      const auth = clientAuth();
      auth.languageCode = locale;
      await sendPasswordResetEmail(auth, email).catch((failure: { code?: string }) => {
        // No revelamos si el correo existe o no.
        if (failure.code !== "auth/user-not-found") throw failure;
      });
      setSent(true);
      if (usingEmulators) setDevLink(await findEmulatorResetLink(email, locale));
    } catch (failure) {
      setError(m[errorKey(failure)]);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="space-y-3">
        <p role="status" className="rounded-lg bg-sea/10 p-3 font-medium text-sea-deep">{m["auth.forgotSent"]}</p>
        {devLink && (
          <a href={devLink} className="btn btn-ghost w-full border-dashed text-center">{m["auth.devResetLink"]}</a>
        )}
      </div>
    );
  }

  return (
    <FormShell onSubmit={submit} error={error} busy={busy} busyLabel={m["auth.working"]} submitLabel={m["auth.forgotSubmit"]}>
      <Field label={m["auth.email"]} name="email" type="email" autoComplete="email" ltr />
    </FormShell>
  );
}

export function ResetForm({ locale, messages: m, oobCode }: FormProps & { oobCode: string }) {
  const [status, setStatus] = useState<"form" | "done" | "invalid">(oobCode ? "form" : "invalid");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const password = String(new FormData(event.currentTarget).get("password"));
    if (password.length < 8) return setError(m["auth.errorWeakPassword"]);
    setBusy(true);
    setError(null);
    try {
      await confirmPasswordReset(clientAuth(), oobCode, password);
      setStatus("done");
    } catch (failure) {
      const code = (failure as { code?: string }).code;
      if (code === "auth/invalid-action-code" || code === "auth/expired-action-code") setStatus("invalid");
      else setError(m[errorKey(failure)]);
    } finally {
      setBusy(false);
    }
  }

  if (status === "done") {
    return (
      <div className="space-y-3">
        <p role="status" className="rounded-lg bg-sea/10 p-3 font-medium text-sea-deep">{m["auth.resetDone"]}</p>
        <Link href={`/${locale}/ingresar`} className="btn btn-primary w-full">{m["auth.loginSubmit"]}</Link>
      </div>
    );
  }
  if (status === "invalid") {
    return (
      <div className="space-y-3">
        <p role="alert" className="rounded-lg bg-danger/10 p-3 font-medium text-danger-deep">{m["auth.resetInvalid"]}</p>
        <Link href={`/${locale}/recuperar`} className="btn btn-primary w-full">{m["auth.requestNew"]}</Link>
      </div>
    );
  }
  return (
    <FormShell onSubmit={submit} error={error} busy={busy} busyLabel={m["auth.working"]} submitLabel={m["auth.resetSubmit"]}>
      <Field label={m["auth.newPassword"]} name="password" type="password" autoComplete="new-password" hint={m["auth.passwordHint"]} ltr />
    </FormShell>
  );
}
