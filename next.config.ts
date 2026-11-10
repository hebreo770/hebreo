import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
const usesEmulators = process.env.NEXT_PUBLIC_USE_FIREBASE_EMULATORS === "true";
/** Videos y miniaturas en Backblaze B2 o Cloudflare R2 (enlaces firmados). */
const R2 = "https://*.r2.cloudflarestorage.com https://*.backblazeb2.com";

/**
 * Política de seguridad del contenido: el navegador solo carga scripts, estilos, videos y
 * conexiones de los lugares que la academia usa de verdad. Bloquea código de terceros
 * y que otro sitio muestre la academia dentro de un marco.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${R2}`,
  `media-src 'self' blob: ${R2}`,
  "font-src 'self' data:",
  // Inicio de sesión de Firebase, subida directa de videos a B2/R2 y, en la PC, el simulador.
  `connect-src 'self' https://identitytoolkit.googleapis.com https://securetoken.googleapis.com ${R2}${usesEmulators ? " http://127.0.0.1:9099 http://localhost:9099" : ""}${isDev ? " ws: wss:" : ""}`,
  "worker-src 'self' blob:",
  "frame-src 'none'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // El micrófono solo para la propia academia; nada de cámara, ubicación ni pagos del navegador.
  { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=(), usb=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(isDev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  // Todas las páginas dependen de la sesión o de textos editables desde la base,
  // así que se generan en cada visita y no hace falta el prerenderizado parcial.
  cacheComponents: false,
  partialPrefetching: false,
  // El indicador de desarrollo tapaba el botón Salir de la barra lateral.
  devIndicators: false,
  // No anunciar con qué está hecho el sitio.
  poweredByHeader: false,
  async headers() {
    return [{ source: "/(.*)", headers: securityHeaders }];
  },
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
