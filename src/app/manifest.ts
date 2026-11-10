import type { MetadataRoute } from "next";

/** Permite "agregar a la pantalla de inicio" en el celular: se abre como una app, sin barra del navegador. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Viví · No estudies español. Viví en español.",
    short_name: "Viví",
    description: "Academia de español para hebreohablantes.",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf4e6",
    theme_color: "#fbf4e6",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
