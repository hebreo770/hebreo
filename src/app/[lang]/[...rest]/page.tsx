import { notFound } from "next/navigation";

// Cualquier dirección inexistente muestra la página "no encontrado" en el idioma correcto.
export default function CatchAll() {
  notFound();
}
