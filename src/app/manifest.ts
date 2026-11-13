import type { MetadataRoute } from "next";

/** Permite "agregar a la pantalla de inicio" en el celular: se abre como una app, sin barra del navegador. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Español para viajeros · ספרדית למטיילים",
    short_name: "ספרדית למטיילים",
    description: "Academia de español para hebreohablantes.",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf4e6",
    theme_color: "#fbf4e6",
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
