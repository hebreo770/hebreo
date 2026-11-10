import type { Avatar } from "./types";

/** Dibujo del personaje. El mismo diseño se usa en el creador, en las misiones y (con figuras) en el mapa. */
export function AvatarSvg({ avatar, className = "size-24", title }: { avatar: Avatar; className?: string; title?: string }) {
  const { skin, hair, hairColor, shirt } = avatar;
  return (
    <svg viewBox="0 0 120 150" className={className} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <ellipse cx="60" cy="144" rx="34" ry="5" fill="rgb(21 35 63 / 0.12)" />
      {hair === "long" && <path d="M28 52c0-26 14-40 32-40s32 14 32 40v46H28z" fill={hairColor} />}
      <path d="M22 146c2-32 18-46 38-46s36 14 38 46z" fill={shirt} />
      <path d="M50 98h20v12a10 10 0 01-20 0z" fill={skin} />
      <circle cx="60" cy="62" r="30" fill={skin} />
      {hair === "short" && <path d="M30 58c0-22 13-32 30-32s30 10 30 32c-6-10-18-14-30-14s-24 4-30 14z" fill={hairColor} />}
      {hair === "long" && <path d="M30 60c0-22 13-34 30-34s30 12 30 34c-8-12-18-16-30-16S38 48 30 60z" fill={hairColor} />}
      {hair === "curly" && (
        <g fill={hairColor}>
          {[[34, 46], [44, 36], [56, 32], [68, 33], [79, 38], [87, 48], [30, 58], [90, 60]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="10" />
          ))}
        </g>
      )}
      {hair === "bun" && (
        <g fill={hairColor}>
          <circle cx="60" cy="24" r="12" />
          <path d="M30 60c0-22 13-32 30-32s30 10 30 32c-6-10-18-14-30-14s-24 4-30 14z" />
        </g>
      )}
      <circle cx="49" cy="64" r="3.5" fill="#15233f" />
      <circle cx="71" cy="64" r="3.5" fill="#15233f" />
      <path d="M51 77c5 5 13 5 18 0" fill="none" stroke="#15233f" strokeWidth="3" strokeLinecap="round" />
      <circle cx="42" cy="73" r="4" fill="#e9805f" opacity="0.35" />
      <circle cx="78" cy="73" r="4" fill="#e9805f" opacity="0.35" />
    </svg>
  );
}
