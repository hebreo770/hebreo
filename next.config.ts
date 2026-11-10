import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Todas las páginas dependen de la sesión o de textos editables desde la base,
  // así que se generan en cada visita y no hace falta el prerenderizado parcial.
  cacheComponents: false,
  partialPrefetching: false,
  // El indicador de desarrollo tapaba el botón Salir de la barra lateral.
  devIndicators: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
