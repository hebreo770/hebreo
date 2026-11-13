import type { ReactNode } from "react";
import { STREET, type Place } from "./places";
import type { Avatar } from "./types";

/**
 * Dibujos de la calle (SVG hecho a mano, sin imágenes externas).
 * Coordenadas en unidades de calle: cada fachada mide STREET.facade de ancho y apoya en STREET.ground.
 */

const W = STREET.facade;
const G = STREET.ground;
const INK = "#15233f";

/** Oscurece o aclara un color #rrggbb. */
function shade(hex: string, amount: number) {
  const n = Number.parseInt(hex.slice(1), 16);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(v + amount * 255)));
  return `#${[(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => f(v).toString(16).padStart(2, "0")).join("")}`;
}

function Window({ x, y, w = 46, h = 58, plant = false, curtain }: { x: number; y: number; w?: number; h?: number; plant?: boolean; curtain?: string }) {
  return (
    <g>
      <rect x={x - 4} y={y - 4} width={w + 8} height={h + 8} rx="4" fill="#ffffff" opacity="0.85" />
      <rect x={x} y={y} width={w} height={h} rx="2" fill="#9ad1e6" />
      <path d={`M${x + 6} ${y + h - 8} L${x + w - 14} ${y + 6}`} stroke="#ffffff" strokeWidth="5" opacity="0.5" strokeLinecap="round" />
      <rect x={x + w / 2 - 1.5} y={y} width="3" height={h} fill="#ffffff" opacity="0.9" />
      {curtain && <path d={`M${x} ${y} h${w * 0.32} q-6 ${h * 0.5} 0 ${h} h-${w * 0.32}z`} fill={curtain} opacity="0.9" />}
      <rect x={x - 6} y={y + h + 2} width={w + 12} height="6" rx="2" fill={shade("#dfd0b4", -0.08)} />
      {plant && (
        <g>
          <rect x={x + 6} y={y + h - 8} width={w - 12} height="10" rx="2" fill="#a0662f" />
          {[0, 1, 2, 3].map((i) => <circle key={i} cx={x + 10 + i * ((w - 20) / 3)} cy={y + h - 12} r="7" fill={i % 2 ? "#4f8f3e" : "#6fb257"} />)}
        </g>
      )}
    </g>
  );
}

function Awning({ y, color, width = W - 40, x = 20 }: { y: number; color: string; width?: number; x?: number }) {
  const stripes = 9;
  const sw = width / stripes;
  return (
    <g>
      {Array.from({ length: stripes }, (_, i) => (
        <path
          key={i}
          d={`M${x + i * sw} ${y} h${sw} v26 a${sw / 2} ${sw / 2.6} 0 0 1 -${sw} 0z`}
          fill={i % 2 ? "#ffffff" : color}
        />
      ))}
      <rect x={x - 4} y={y - 6} width={width + 8} height="8" rx="3" fill={shade(color, -0.15)} />
    </g>
  );
}

function Sign({ text, y, color, icon }: { text: string; y: number; color: string; icon?: ReactNode }) {
  const width = Math.min(W - 40, 40 + text.length * 15);
  const x = (W - width) / 2;
  return (
    <g>
      <rect x={x} y={y} width={width} height="40" rx="8" fill={color} />
      <rect x={x + 4} y={y + 4} width={width - 8} height="32" rx="6" fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="2" />
      {icon}
      <text x={W / 2} y={y + 27} textAnchor="middle" fontSize="20" fontWeight="800" fill="#ffffff" letterSpacing="1.5" fontFamily="var(--font-display), system-ui, sans-serif">
        {text}
      </text>
    </g>
  );
}

function Door({ color, locked, label }: { color: string; locked: boolean; label?: string }) {
  const x = W / 2 - 36;
  return (
    <g>
      <rect x={x - 6} y={G - 124} width="84" height="124" rx="6" fill={shade(color, -0.25)} />
      <rect x={x} y={G - 118} width="72" height="118" rx="4" fill={locked ? "#7d8597" : "#6b4129"} />
      {!locked && (
        <>
          <rect x={x + 8} y={G - 108} width="56" height="48" rx="3" fill="#9ad1e6" opacity="0.9" />
          <circle cx={x + 60} cy={G - 50} r="4" fill="#f5b62e" />
        </>
      )}
      {label && !locked && <text x={W / 2} y={G - 70} textAnchor="middle" fontSize="13" fontWeight="700" fill="#ffffff">{label}</text>}
      <rect x={x - 10} y={G - 4} width="92" height="6" rx="2" fill="#b9a780" />
    </g>
  );
}

/** Persiana baja con candado: el lugar todavía no se abrió en la historia. */
function Shutter({ y }: { y: number }) {
  const x = 26;
  const width = W - 52;
  const height = G - y;
  return (
    <g>
      <rect x={x} y={y} width={width} height={height} rx="4" fill="#9aa3b5" />
      {Array.from({ length: Math.floor(height / 10) }, (_, i) => (
        <rect key={i} x={x} y={y + 6 + i * 10} width={width} height="3" fill="#7d8597" opacity="0.7" />
      ))}
      <rect x={W / 2 - 52} y={y + height / 2 - 34} width="104" height="30" rx="6" fill={INK} opacity="0.85" />
      <text x={W / 2} y={y + height / 2 - 14} textAnchor="middle" fontSize="15" fontWeight="800" fill="#ffffff" letterSpacing="2">CERRADO</text>
      <g transform={`translate(${W / 2 - 14} ${y + height / 2 + 8})`}>
        <path d="M6 14v-6a8 8 0 0116 0v6" fill="none" stroke={INK} strokeWidth="5" />
        <rect x="0" y="13" width="28" height="22" rx="4" fill={INK} />
        <circle cx="14" cy="24" r="3" fill="#f5b62e" />
      </g>
    </g>
  );
}

function Body({ top, color, children }: { top: number; color: string; children?: ReactNode }) {
  return (
    <g>
      <rect x="10" y={top} width={W - 20} height={G - top} fill={color} />
      <rect x={W - 34} y={top} width="24" height={G - top} fill={shade(color, -0.08)} />
      <rect x="4" y={top - 14} width={W - 8} height="16" rx="3" fill={shade(color, -0.18)} />
      {children}
    </g>
  );
}

function Crates() {
  const fruits = [["#c33a22", "#e9805f"], ["#f5b62e", "#f7cf6b"], ["#6fb257", "#4f8f3e"]];
  return (
    <g>
      {fruits.map(([a, b], i) => (
        <g key={i} transform={`translate(${30 + i * 52} ${G - 46})`}>
          {[0, 1, 2, 3].map((k) => <circle key={k} cx={8 + (k % 2) * 16 + (k > 1 ? 8 : 0)} cy={k > 1 ? 4 : 12} r="8" fill={k % 2 ? a : b} />)}
          <rect x="-2" y="14" width="44" height="30" rx="3" fill="#c79a5b" />
          <rect x="-2" y="22" width="44" height="3" fill="#a0662f" />
        </g>
      ))}
    </g>
  );
}

function CafeTable({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d={`M-34 ${G - 96} q34 -30 68 0z`} fill="#c33a22" />
      <path d={`M-34 ${G - 96} q17 -14 34 -16 v16z`} fill="#ffffff" opacity="0.5" />
      <rect x="-2" y={G - 96} width="4" height="60" fill={INK} />
      <rect x="-20" y={G - 40} width="40" height="5" rx="2" fill={INK} />
      <rect x="-3" y={G - 36} width="6" height="36" fill={INK} />
      <rect x="-36" y={G - 26} width="14" height="26" rx="2" fill="#a0662f" />
      <rect x="22" y={G - 26} width="14" height="26" rx="2" fill="#a0662f" />
    </g>
  );
}

function Tree({ x, scale = 1, y = G }: { x: number; scale?: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="0" rx="26" ry="6" fill={INK} opacity="0.12" />
      <rect x="-5" y="-70" width="10" height="70" rx="3" fill="#8a5a2b" />
      <circle cx="0" cy="-96" r="40" fill="#4f8f3e" />
      <circle cx="-22" cy="-80" r="24" fill="#5c9e4a" />
      <circle cx="22" cy="-84" r="26" fill="#5c9e4a" />
      <circle cx="-8" cy="-112" r="20" fill="#6fb257" />
    </g>
  );
}

function Facade({ place, locked }: { place: Place; locked: boolean }) {
  const c = place.color;
  const a = place.accent;
  switch (place.kind) {
    case "home":
      return (
        <g>
          <Body top={60} color={c}>
            {[80, 160, 240].map((y) => [44, 152, 260].map((x) => <Window key={`${x}-${y}`} x={x} y={y} plant={y === 160 && x !== 152} curtain={y === 80 && x === 44 ? "#f5b62e" : undefined} />))}
            {[160, 240].map((y) => <rect key={y} x="30" y={y + 64} width="80" height="6" rx="2" fill={a} />)}
          </Body>
          <Sign text={place.sign} y={300} color={a} />
          <Door color={c} locked={locked} label="3B" />
          <rect x={W / 2 + 46} y={G - 92} width="18" height="30" rx="3" fill={INK} />
          {[0, 1, 2].map((i) => <rect key={i} x={W / 2 + 50} y={G - 87 + i * 8} width="10" height="4" rx="1" fill="#fbf4e6" />)}
        </g>
      );
    case "market":
      return (
        <g>
          <Body top={150} color={c}>
            {[56, 154, 252].map((x) => <Window key={x} x={x} y={182} w={52} h={46} />)}
          </Body>
          <Sign text={place.sign} y={252} color={a} />
          <Awning y={302} color={a} />
          <rect x="24" y={338} width={W - 48} height="132" fill="#f7fbfa" />
          {!locked && [0, 1, 2].map((s) => (
            <g key={s} transform={`translate(${30 + s * 112} 350)`}>
              {[0, 1, 2].map((r) => (
                <g key={r}>
                  <rect x="0" y={14 + r * 30} width="70" height="4" fill="#dfd0b4" />
                  {[0, 1, 2, 3].map((k) => <rect key={k} x={4 + k * 17} y={r * 30} width="12" height="14" rx="2" fill={["#c33a22", "#f5b62e", "#3a86d6", "#7b4bb7"][(k + r + s) % 4]} />)}
                </g>
              ))}
            </g>
          ))}
          {locked ? <Shutter y={338} /> : <><Door color={c} locked={false} /><Crates /></>}
        </g>
      );
    case "cafe":
      return (
        <g>
          <Body top={170} color={c}>
            {[60, 250].map((x) => <Window key={x} x={x} y={200} w={50} h={60} plant />)}
          </Body>
          <Sign
            text={place.sign}
            y={280}
            color={a}
            icon={
              <g transform={`translate(${W / 2 - 74} 288)`}>
                <path d="M0 6h18v12a8 8 0 01-8 8h-2a8 8 0 01-8-8z" fill="#ffffff" />
                <path d="M18 9h4a4 4 0 010 8h-4" fill="none" stroke="#ffffff" strokeWidth="3" />
              </g>
            }
          />
          <Awning y={326} color={a} />
          <rect x="24" y={360} width={W - 48} height="110" fill="#fff7ea" />
          {locked ? <Shutter y={360} /> : (
            <>
              <rect x="34" y={372} width="96" height="70" rx="4" fill="#9ad1e6" />
              <rect x={W - 130} y={372} width="96" height="70" rx="4" fill="#9ad1e6" />
              <Door color={c} locked={false} />
              <CafeTable x={-14} />
              <CafeTable x={W + 14} />
            </>
          )}
        </g>
      );
    case "park":
      return (
        <g>
          <rect x="0" y={G - 30} width={W} height="30" fill="#8cc26e" />
          <Tree x={46} scale={1.15} />
          <Tree x={W - 46} scale={1.25} />
          <Tree x={W / 2 + 100} scale={0.8} />
          {!locked && (
            <g>
              <ellipse cx={W / 2 - 70} cy={G - 16} rx="46" ry="10" fill="#9ad1e6" />
              <rect x={W / 2 - 80} y={G - 70} width="20" height="56" rx="4" fill="#d8c8a6" />
              <path d={`M${W / 2 - 70} ${G - 70} q-20 -10 -30 20 M${W / 2 - 70} ${G - 70} q20 -10 30 20`} fill="none" stroke="#9ad1e6" strokeWidth="4" />
              <rect x={W / 2 + 40} y={G - 40} width="70" height="8" rx="3" fill="#a0662f" />
              <rect x={W / 2 + 40} y={G - 58} width="70" height="6" rx="3" fill="#a0662f" />
              <rect x={W / 2 + 44} y={G - 32} width="6" height="32" fill={INK} />
              <rect x={W / 2 + 100} y={G - 32} width="6" height="32" fill={INK} />
            </g>
          )}
          <g>
            <rect x="20" y={G - 100} width="10" height="100" fill={INK} />
            <rect x={W - 30} y={G - 100} width="10" height="100" fill={INK} />
            <path d={`M20 ${G - 96} Q${W / 2} ${G - 170} ${W - 20} ${G - 96}`} fill="none" stroke={INK} strokeWidth="10" />
            <Sign text={place.sign} y={G - 176} color={a} />
          </g>
          {[...Array(13)].map((_, i) => (
            <rect key={i} x={36 + i * 23} y={G - 40} width="6" height="40" rx="2" fill={locked ? "#7d8597" : "#ffffff"} opacity={locked ? 1 : 0.85} />
          ))}
          <rect x="30" y={G - 34} width={W - 60} height="5" fill={locked ? "#7d8597" : "#ffffff"} opacity={locked ? 1 : 0.85} />
          {locked && (
            <g transform={`translate(${W / 2 - 14} ${G - 64})`}>
              <path d="M6 14v-6a8 8 0 0116 0v6" fill="none" stroke={INK} strokeWidth="5" />
              <rect x="0" y="13" width="28" height="22" rx="4" fill={INK} />
            </g>
          )}
        </g>
      );
    case "shop":
      return (
        <g>
          <Body top={120} color={c}>
            {[52, 154, 256].map((x) => <Window key={x} x={x} y={150} w={52} h={70} curtain={x === 154 ? "#3a86d6" : undefined} />)}
          </Body>
          <Sign text={place.sign} y={250} color={a} />
          <Awning y={300} color={a} />
          <rect x="24" y={334} width={W - 48} height="136" fill="#f4f8fd" />
          {locked ? <Shutter y={334} /> : (
            <>
              {[50, W - 100].map((x, i) => (
                <g key={x} transform={`translate(${x} 350)`}>
                  <rect x="0" y="0" width="50" height="104" rx="4" fill="#9ad1e6" opacity="0.6" />
                  <circle cx="25" cy="22" r="10" fill="#e9c7a5" />
                  <path d="M10 40h30l4 40H6z" fill={i ? "#c33a22" : "#7b4bb7"} />
                </g>
              ))}
              <Door color={c} locked={false} />
            </>
          )}
        </g>
      );
    case "hospital":
      return (
        <g>
          <Body top={70} color={c}>
            {[110, 200].map((y) => [44, 152, 260].map((x) => <Window key={`${x}-${y}`} x={x} y={y} />))}
            <g transform={`translate(${W / 2 - 22} 18)`}>
              <rect x="14" y="0" width="16" height="44" fill={a} />
              <rect x="0" y="14" width="44" height="16" fill={a} />
            </g>
          </Body>
          <Sign text={place.sign} y={292} color={a} />
          <rect x="24" y={342} width={W - 48} height="128" fill="#eef6fa" />
          {locked ? <Shutter y={342} /> : (
            <>
              <rect x="40" y={356} width="90" height="70" rx="4" fill="#9ad1e6" />
              <rect x={W - 130} y={356} width="90" height="70" rx="4" fill="#9ad1e6" />
              <Door color="#c9d5e2" locked={false} />
            </>
          )}
        </g>
      );
    case "office":
      return (
        <g>
          <Body top={90} color={c}>
            {[120, 196, 272].map((y) => <rect key={y} x="30" y={y} width={W - 60} height="52" rx="3" fill="#9ad1e6" opacity="0.85" />)}
            {[120, 196, 272].map((y) => [110, 190, 270].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="4" height="52" fill="#ffffff" />))}
            <rect x={W - 44} y={30} width="4" height="60" fill={INK} />
            <path d={`M${W - 40} 32h40v24h-40z`} fill="#3a86d6" />
          </Body>
          <Sign
            text={place.sign}
            y={340}
            color={a}
            icon={
              <g transform={`translate(26 348)`}>
                <rect x="0" y="6" width="24" height="18" rx="3" fill="#f5b62e" />
                <rect x="7" y="1" width="10" height="6" rx="2" fill="none" stroke="#f5b62e" strokeWidth="3" />
              </g>
            }
          />
          {locked ? <Shutter y={384} /> : <Door color={c} locked={false} />}
        </g>
      );
    case "university":
      return (
        <g>
          <path d={`M0 160 L${W / 2} 92 L${W} 160z`} fill={shade(c, -0.12)} />
          <path d={`M30 154 L${W / 2} 108 L${W - 30} 154z`} fill={c} />
          <Body top={160} color={c}>
            {[40, 100, 160, 220, 280].map((x) => (
              <g key={x}>
                <rect x={x} y={196} width="26" height={G - 236} fill="#ffffff" />
                <rect x={x - 4} y={190} width="34" height="10" fill={shade(c, -0.1)} />
              </g>
            ))}
          </Body>
          <text x={W / 2} y={148} textAnchor="middle" fontSize="18" fontWeight="800" fill={INK} letterSpacing="2">{place.sign}</text>
          {[0, 1, 2].map((i) => <rect key={i} x={20 - i * 8} y={G - 14 + i * 5} width={W - 40 + i * 16} height="5" fill={shade(c, -0.15 - i * 0.05)} />)}
          {locked ? <Shutter y={330} /> : <Door color={c} locked={false} />}
        </g>
      );
  }
}

/** Altura del techo de cada tipo de edificio: la marca de la misión flota encima. */
export const ROOF_Y: Record<Place["kind"], number> = {
  home: 46,
  market: 136,
  cafe: 156,
  park: G - 186,
  shop: 106,
  hospital: 18,
  office: 30,
  university: 92,
};

/** Una fachada completa en su lugar de la calle, con su sombra en la vereda. */
export function StreetFacade({ place, locked }: { place: Place; locked: boolean }) {
  return (
    <g transform={`translate(${place.x} 0)`} data-place={place.id}>
      <ellipse cx={W / 2} cy={G + 6} rx={W / 2} ry="10" fill={INK} opacity="0.1" />
      <g opacity={locked ? 0.92 : 1}>
        <Facade place={place} locked={locked} />
      </g>
    </g>
  );
}

/** Vereda, cordón y calle, a lo largo de toda la ciudad. */
export function Ground({ length }: { length: number }) {
  return (
    <g>
      <rect x="0" y={G} width={length} height="52" fill="#e3d4b3" />
      {Array.from({ length: Math.ceil(length / 60) }, (_, i) => (
        <rect key={i} x={i * 60} y={G} width="2" height="52" fill="#cdbb95" />
      ))}
      <rect x="0" y={G + 26} width={length} height="2" fill="#cdbb95" />
      <rect x="0" y={G + 52} width={length} height="10" fill="#b9a780" />
      <rect x="0" y={G + 62} width={length} height={STREET.height - G - 62} fill="#3a4560" />
      {Array.from({ length: Math.ceil(length / 120) }, (_, i) => (
        <rect key={i} x={i * 120 + 20} y={STREET.height - 26} width="60" height="5" rx="2" fill="#fbf4e6" opacity="0.8" />
      ))}
    </g>
  );
}

/** Faroles y árboles entre fachada y fachada. */
export function StreetProps({ places }: { places: Place[] }) {
  return (
    <g>
      {places.slice(0, -1).map((place, i) => {
        const x = place.x + W + STREET.gap / 2;
        return i % 2 === 0 ? <Tree key={place.id} x={x} scale={0.95} /> : <Lamp key={place.id} x={x} />;
      })}
      <Tree x={places[0].x - 120} />
      <Lamp x={places[places.length - 1].x + W + 120} />
    </g>
  );
}

function Lamp({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} ${G})`}>
      <ellipse cx="0" cy="2" rx="18" ry="4" fill={INK} opacity="0.12" />
      <rect x="-4" y="-180" width="8" height="180" rx="3" fill={INK} />
      <path d="M0 -176 q0 -20 26 -20" fill="none" stroke={INK} strokeWidth="6" />
      <path d="M14 -196 h26 l-6 14 h-14z" fill={INK} />
      <ellipse cx="27" cy="-180" rx="9" ry="5" fill="#f5b62e" />
    </g>
  );
}

/** Edificios lejanos, en celeste: se mueven más lento que la calle (profundidad). */
export function Skyline({ width, height }: { width: number; height: number }) {
  const blocks: { x: number; w: number; h: number }[] = [];
  let x = 0;
  let seed = 7;
  const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
  while (x < width) {
    const w = 60 + rnd() * 90;
    blocks.push({ x, w, h: 120 + rnd() * 160 });
    x += w + 8;
  }
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width="100%" height="100%" preserveAspectRatio="none" aria-hidden="true">
      {blocks.map((b, i) => (
        <g key={i}>
          <rect x={b.x} y={height - b.h} width={b.w} height={b.h} rx="4" fill={i % 3 ? "#b8d3e6" : "#a9c7de"} />
          {Array.from({ length: Math.floor(b.h / 34) }, (_, k) => (
            <rect key={k} x={b.x + 10} y={height - b.h + 14 + k * 34} width={b.w - 20} height="10" rx="2" fill="#d4e5f1" opacity="0.7" />
          ))}
        </g>
      ))}
    </svg>
  );
}

const HAIR: Record<Avatar["hair"], (color: string) => ReactNode> = {
  short: (c) => <path d="M-15 -122c0-14 7-20 15-20s15 6 15 20c-4-6-9-8-15-8s-11 2-15 8z" fill={c} />,
  long: (c) => <path d="M-16 -118c0-16 7-24 16-24s16 8 16 24v26h-6v-20c-3-4-6-6-10-6s-7 2-10 6v20h-6z" fill={c} />,
  curly: (c) => (
    <g fill={c}>
      {[[-12, -128], [-5, -136], [4, -137], [12, -130], [-15, -120], [15, -120]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r="7" />)}
    </g>
  ),
  bun: (c) => (
    <g fill={c}>
      <circle cx="0" cy="-146" r="8" />
      <path d="M-15 -122c0-14 7-20 15-20s15 6 15 20c-4-6-9-8-15-8s-11 2-15 8z" />
    </g>
  ),
  none: () => null,
};

/**
 * Personaje de cuerpo entero. Con la clase "walking" en un contenedor padre, piernas y brazos
 * se balancean (ver globals.css). Los pies apoyan en y=0.
 */
export function Person({ avatar, scale = 1 }: { avatar: Avatar; scale?: number }) {
  const pants = "#2b3a5c";
  return (
    <svg viewBox="-40 -160 80 166" width={80 * scale} height={166 * scale} className="person overflow-visible" aria-hidden="true">
      <ellipse cx="0" cy="2" rx="22" ry="5" fill={INK} opacity="0.18" />
      <g className="leg leg-back">
        <rect x="-9" y="-56" width="11" height="56" rx="5" fill={shade(pants, -0.1)} />
        <rect x="-12" y="-6" width="16" height="7" rx="3" fill={INK} />
      </g>
      <g className="arm arm-back">
        <rect x="-5" y="-96" width="9" height="42" rx="4.5" fill={shade(avatar.shirt, -0.15)} />
        <circle cx="-0.5" cy="-54" r="5" fill={avatar.skin} />
      </g>
      <rect x="-15" y="-100" width="30" height="48" rx="11" fill={avatar.shirt} />
      <g className="leg leg-front">
        <rect x="-2" y="-56" width="11" height="56" rx="5" fill={pants} />
        <rect x="-4" y="-6" width="16" height="7" rx="3" fill={INK} />
      </g>
      <rect x="-15" y="-60" width="30" height="10" rx="4" fill={pants} />
      <rect x="-5" y="-108" width="10" height="10" rx="3" fill={avatar.skin} />
      <circle cx="0" cy="-122" r="17" fill={avatar.skin} />
      {HAIR[avatar.hair](avatar.hairColor)}
      <circle cx="6" cy="-123" r="2.2" fill={INK} />
      <circle cx="-4" cy="-123" r="2.2" fill={INK} />
      <path d="M-2 -114q4 3 9 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <circle cx="11" cy="-117" r="3" fill="#e9805f" opacity="0.4" />
      <g className="arm arm-front">
        <rect x="-4" y="-96" width="9" height="42" rx="4.5" fill={avatar.shirt} />
        <circle cx="0.5" cy="-54" r="5" fill={avatar.skin} />
      </g>
    </svg>
  );
}

/** Auto que pasa por la calle. */
export function Car({ color }: { color: string }) {
  return (
    <svg viewBox="0 0 120 54" width="120" height="54" aria-hidden="true">
      <ellipse cx="60" cy="50" rx="56" ry="4" fill={INK} opacity="0.25" />
      <path d="M8 38v-12a6 6 0 016-6h16l14-14h38l16 14h12a6 6 0 016 6v12z" fill={color} />
      <path d="M48 10h16v12H36zM70 10h10l12 12H70z" fill="#d6eef7" />
      <rect x="4" y="36" width="112" height="6" rx="3" fill={shade(color, -0.2)} />
      <circle cx="32" cy="42" r="9" fill={INK} />
      <circle cx="32" cy="42" r="4" fill="#cfd5df" />
      <circle cx="90" cy="42" r="9" fill={INK} />
      <circle cx="90" cy="42" r="4" fill="#cfd5df" />
      <rect x="110" y="28" width="6" height="5" rx="2" fill="#f5b62e" />
    </svg>
  );
}
