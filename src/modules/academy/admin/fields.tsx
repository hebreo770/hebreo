import type { Bilingual } from "../types";

/** Par de campos español/hebreo con la dirección de escritura correcta en cada uno. */
export function BilingualFields(props: {
  name: string;
  labels: { es: string; he: string };
  defaults?: Bilingual;
  textarea?: boolean;
  required?: boolean;
}) {
  const fields = [
    { locale: "es" as const, dir: "ltr" as const },
    { locale: "he" as const, dir: "rtl" as const },
  ];
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {fields.map(({ locale, dir }) => {
        const id = `${props.name}_${locale}`;
        const common = {
          id,
          name: id,
          dir,
          defaultValue: props.defaults?.[locale] ?? "",
          required: props.required,
          className: "field-input py-2",
        };
        return (
          <div key={locale}>
            <label htmlFor={id} className="field-label">{props.labels[locale]}</label>
            {props.textarea ? <textarea rows={3} {...common} /> : <input {...common} />}
          </div>
        );
      })}
    </div>
  );
}

export function FormMessage({ state, messages }: { state: { status: string; error?: string }; messages: Record<string, string> }) {
  if (state.status === "error") {
    return <p role="alert" className="rounded-lg bg-danger/10 p-3 text-sm font-medium text-danger-deep">{messages[state.error ?? "common.error"] ?? messages["common.error"]}</p>;
  }
  if (state.status === "ok") {
    return <p role="status" className="rounded-lg bg-sea/10 p-3 text-sm font-medium text-sea-deep">{messages["common.saved"]}</p>;
  }
  return null;
}
