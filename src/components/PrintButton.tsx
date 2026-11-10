"use client";

/** Abre la ventana de impresión: desde ahí se puede guardar como PDF. */
export function PrintButton({ label }: { label: string }) {
  return (
    <button type="button" onClick={() => window.print()} className="btn btn-primary print:hidden">
      {label}
    </button>
  );
}
