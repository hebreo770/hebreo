"use client";

import { useRef, type ReactNode } from "react";

/** Formulario que pide confirmación antes de una acción importante. */
export function ConfirmForm(props: {
  action: (form: FormData) => void;
  hidden: Record<string, string>;
  triggerLabel: string;
  triggerClassName?: string;
  disabled?: boolean;
  title: string;
  text: string;
  confirmLabel: string;
  cancelLabel: string;
  children?: ReactNode;
  /** Campos dentro de la ventana de confirmación (por ejemplo, el motivo). */
  dialogFields?: ReactNode;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  return (
    <form ref={formRef} action={props.action} className="flex items-center gap-2">
      {Object.entries(props.hidden).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      {props.children}
      <button
        type="button"
        disabled={props.disabled}
        onClick={() => dialogRef.current?.showModal()}
        className={props.triggerClassName ?? "btn btn-ghost btn-small"}
      >
        {props.triggerLabel}
      </button>
      <dialog ref={dialogRef} className="m-auto w-[min(92vw,26rem)] rounded-2xl p-6 text-ink shadow-card backdrop:bg-ink/50">
        <h2 className="font-display text-2xl">{props.title}</h2>
        <p className="mt-2 text-ink-soft">{props.text}</p>
        {props.dialogFields && <div className="mt-4">{props.dialogFields}</div>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="btn btn-ghost btn-small" onClick={() => dialogRef.current?.close()}>
            {props.cancelLabel}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-small"
            onClick={() => {
              dialogRef.current?.close();
              formRef.current?.requestSubmit();
            }}
          >
            {props.confirmLabel}
          </button>
        </div>
      </dialog>
    </form>
  );
}
