"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";

const COOKIE = "tz";

function currentCookie(): string | null {
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${COOKIE}=`));
  return match ? decodeURIComponent(match.slice(COOKIE.length + 1)) : null;
}

/**
 * Guarda la zona horaria del navegador en una cookie para que el servidor muestre
 * los horarios de las videollamadas en la hora local de cada persona.
 * Está en todas las páginas: así, al entrar al panel, la zona ya es conocida.
 */
export function TimeZoneSync() {
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => {
    let zone: string;
    try {
      zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    } catch {
      return;
    }
    if (!zone || zone === currentCookie()) return;
    document.cookie = `${COOKIE}=${encodeURIComponent(zone)}; path=/; max-age=31536000; samesite=lax`;
    // Solo el panel muestra horarios: ahí hace falta volver a dibujar con la hora correcta.
    if (pathname.includes("/panel")) router.refresh();
  }, [pathname, router]);
  return null;
}
