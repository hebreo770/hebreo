import Link from "next/link";
import type { Locale } from "@/modules/i18n/config";

/** Medidas reales de cada logo (para que la página no salte al cargarlo). */
const LOGO_SIZE: Record<Locale, { width: number; height: number }> = { es: { width: 900, height: 261 }, he: { width: 900, height: 285 } };

/** Logo de la academia: en español «Español para viajeros» y en hebreo «ספרדית למטיילים». */
export function Logo({ locale, name, className = "h-10 w-auto" }: { locale: Locale; name: string; className?: string }) {
  return (
    <Link href={`/${locale}`} className="inline-flex shrink-0 items-center">
      {/* eslint-disable-next-line @next/next/no-img-element -- logo fijo y liviano, igual en todas las páginas */}
      <img src={`/brand/logo-${locale}.webp`} alt={name} width={LOGO_SIZE[locale].width} height={LOGO_SIZE[locale].height} className={className} />
    </Link>
  );
}

/** Ciudad ilustrada de la portada. Es decorativa y no cambia con la dirección del idioma. */
export function CityScene() {
  const windows = (x: number, y: number, cols: number, rows: number, fill: string) =>
    Array.from({ length: cols * rows }, (_, i) => (
      <rect key={i} x={x + (i % cols) * 18} y={y + Math.floor(i / cols) * 22} width="10" height="13" rx="1.5" fill={fill} />
    ));
  return (
    <svg viewBox="0 0 480 240" className="block w-full" aria-hidden="true">
      <rect width="480" height="240" fill="#f7dfa8" />
      <circle className="sun-breathe" cx="390" cy="62" r="34" fill="var(--color-sun)" />
      <path d="M0 150l40-34 44 22 52-44 60 40 54-30 70 36 60-26 100 40v86H0z" fill="#e7cf9e" />

      <rect x="28" y="72" width="92" height="124" fill="var(--color-ink)" />
      <g>{windows(40, 86, 4, 4, "var(--color-sun)")}</g>

      <rect x="132" y="112" width="112" height="84" fill="var(--color-sea)" />
      <path d="M126 112h124l-8 22H134z" fill="var(--color-stamp)" />
      <path d="M150 112l-4 22M174 112l-2 22M198 112v22M222 112l4 22" stroke="#fbf4e6" strokeWidth="5" />
      <rect x="146" y="146" width="36" height="50" rx="2" fill="#fbf4e6" />
      <rect x="194" y="146" width="38" height="28" rx="2" fill="#fbf4e6" />

      <rect x="256" y="92" width="86" height="104" fill="var(--color-stamp)" />
      <g>{windows(268, 106, 4, 3, "#fbf4e6")}</g>
      <rect x="284" y="170" width="28" height="26" fill="var(--color-ink)" />

      <rect x="354" y="124" width="98" height="72" fill="#fbf4e6" />
      <path d="M346 124l57-34 57 34z" fill="var(--color-ink)" />
      <g>{windows(368, 138, 4, 2, "var(--color-sea)")}</g>

      <rect y="196" width="480" height="44" fill="#2a3756" />
      <path d="M0 218h480" stroke="#fbf4e6" strokeWidth="3" strokeDasharray="20 16" />

      <g className="bus-drive">
        <rect x="0" y="168" width="104" height="44" rx="9" fill="var(--color-sun)" />
        <rect x="10" y="176" width="20" height="16" rx="2" fill="#2a3756" />
        <rect x="36" y="176" width="20" height="16" rx="2" fill="#2a3756" />
        <rect x="62" y="176" width="20" height="16" rx="2" fill="#2a3756" />
        <rect x="88" y="176" width="16" height="28" rx="2" fill="#2a3756" />
        <circle cx="26" cy="214" r="9" fill="#15233f" />
        <circle cx="80" cy="214" r="9" fill="#15233f" />
      </g>
    </svg>
  );
}

/** Mapa de la primera temporada: siete días unidos por una ruta. */
export function CityMap() {
  const stops: [number, number][] = [
    [62, 268], [150, 196], [84, 110], [214, 66], [302, 146], [392, 84], [432, 234],
  ];
  const route = `M${stops.map(([x, y]) => `${x} ${y}`).join("L")}`;
  const blocks: [number, number, number, number, string][] = [
    [20, 150, 92, 72, "#22345a"], [122, 232, 118, 62, "#22345a"], [136, 100, 70, 62, "#0f7a74"],
    [250, 20, 96, 74, "#22345a"], [240, 186, 110, 62, "#0f7a74"], [362, 130, 100, 64, "#22345a"],
    [20, 20, 96, 60, "#0f7a74"], [376, 16, 86, 40, "#22345a"],
  ];
  return (
    <svg viewBox="0 0 480 320" className="block w-full" aria-hidden="true">
      <rect width="480" height="320" rx="18" fill="#1a2a4b" />
      {blocks.map(([x, y, w, h, fill]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={w} height={h} rx="8" fill={fill} />
      ))}
      <path className="route-flow" d={route} fill="none" stroke="var(--color-sun)" strokeWidth="4" strokeDasharray="12 12" strokeLinecap="round" />
      {stops.map(([x, y], i) => (
        <g key={i}>
          <circle cx={x} cy={y} r="19" fill={i === 6 ? "var(--color-stamp)" : "var(--color-paper)"} stroke="var(--color-sun)" strokeWidth="3" />
          <text x={x} y={y + 6} textAnchor="middle" fontSize="17" fontWeight="700" fill={i === 6 ? "#fff" : "var(--color-ink)"}>{i + 1}</text>
        </g>
      ))}
    </svg>
  );
}

export function CheckIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 20 20" className={className} aria-hidden="true">
      <path d="M4 10.5l4 4 8-9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
