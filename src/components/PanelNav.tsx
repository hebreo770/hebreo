"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export type PanelIcon = "home" | "profile" | "users" | "translations" | "book" | "video" | "map" | "chat" | "shield" | "calendar" | "star" | "chart";

export interface PanelLink {
  href: string;
  label: string;
  icon: PanelIcon;
  exact?: boolean;
  /** Avisos pendientes (invitaciones, mensajes o reportes). */
  count?: number;
  /** En el celular no va en la barra de abajo (se llega desde el ícono de perfil de arriba). */
  secondary?: boolean;
}

function Count({ n, corner }: { n?: number; corner?: boolean }) {
  if (!n) return null;
  return (
    <span
      data-testid="nav-count"
      className={`rounded-full bg-stamp px-1.5 text-xs leading-5 font-bold text-paper ${corner ? "absolute -top-1 start-1/2 ms-2" : "ms-auto"}`}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

const ICONS: Record<PanelIcon, string> = {
  home: "M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z",
  profile: "M12 12a4.5 4.5 0 100-9 4.5 4.5 0 000 9zm-8 9c.6-4.5 4-7 8-7s7.400 2.500 8 7z",
  users: "M9 11a4 4 0 100-8 4 4 0 000 8zm-7 10c.5-4 3.300-6 7-6s6.500 2 7 6zm14-10a3.500 3.500 0 100-7zm2 10h4c-.4-3.400-2.400-5.300-5.300-5.800 1 1.500 1.100 3.800 1.300 5.800z",
  book: "M4 5.500A2.500 2.500 0 016.500 3H20v15H6.500A2.500 2.500 0 004 20.500zM4 20.500A2.500 2.500 0 016.500 18H20v3H6.500A2.500 2.500 0 014 20.500z",
  video: "M3 6a2 2 0 012-2h10a2 2 0 012 2v12a2 2 0 01-2 2H5a2 2 0 01-2-2zm14 4l4-3v10l-4-3z",
  map: "M9 4L3 6v14l6-2 6 2 6-2V4l-6 2zm0 0v14m6-12v14",
  chat: "M4 5h16v11H9l-5 4zM8 9h8M8 12h5",
  calendar: "M4 6h16v14H4zM4 10h16M8 3v5m8-5v5m-6 6h4",
  star: "M12 3l2.700 5.600 6.100.900-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.900z",
  chart: "M4 20V10m6 10V4m6 16v-7m4 7H3",
  shield: "M12 3l8 3v6c0 4.500-3.400 8-8 9-4.600-1-8-4.500-8-9V6zm-3 9l2 2 4-4",
  translations: "M3 5h11M8.500 3v2m3 0c-1 5-4 8-8 10m1.500-7c1 3 4 5.500 7 7m1 6l4.500-10L22 21m-7.500-3h7",
};

function Icon({ name }: { name: PanelIcon }) {
  const stroked = name === "translations" || name === "map" || name === "chat" || name === "shield" || name === "calendar" || name === "star" || name === "chart";
  return (
    <svg viewBox="0 0 24 24" className="size-6 shrink-0" aria-hidden="true">
      <path
        d={ICONS[name]}
        fill={stroked ? "none" : "currentColor"}
        stroke={stroked ? "currentColor" : "none"}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function PanelNav({ links, variant }: { links: PanelLink[]; variant: "side" | "bottom" }) {
  const pathname = usePathname();
  const isActive = (link: PanelLink) =>
    link.exact ? pathname === link.href : pathname === link.href || pathname.startsWith(`${link.href}/`);

  if (variant === "side") {
    return (
      <ul className="space-y-1">
        {links.map((link) => (
          <li key={link.href}>
            <Link
              href={link.href}
              aria-current={isActive(link) ? "page" : undefined}
              className={`flex min-h-11 items-center gap-3 rounded-lg px-3 font-medium transition ${
                isActive(link) ? "bg-ink text-paper" : "text-ink-soft hover:bg-paper-deep hover:text-ink"
              }`}
            >
              <Icon name={link.icon} />
              {link.label}
              <Count n={link.count} />
            </Link>
          </li>
        ))}
      </ul>
    );
  }

  return (
    // Con muchas secciones (administración), la barra se desliza de costado en vez de apretarse.
    <ul className="flex overflow-x-auto">
      {links.filter((link) => !link.secondary).map((link) => (
        <li key={link.href} className="min-w-[4.5rem] flex-1">
          <Link
            href={link.href}
            aria-current={isActive(link) ? "page" : undefined}
            className={`relative flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold ${
              isActive(link) ? "text-stamp" : "text-ink-soft"
            }`}
          >
            <Icon name={link.icon} />
            <Count n={link.count} corner />
            {link.label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
