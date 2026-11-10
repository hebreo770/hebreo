import { NextResponse, type NextRequest } from "next/server";
import { hasLocale, LOCALE_COOKIE, negotiateLocale, type Locale } from "@/modules/i18n/config";

const SESSION_COOKIE = "session";
const YEAR_SECONDS = 60 * 60 * 24 * 365;

function pickLocale(request: NextRequest): Locale {
  const fromQuery = request.nextUrl.searchParams.get("lang");
  if (hasLocale(fromQuery)) return fromQuery;
  const fromCookie = request.cookies.get(LOCALE_COOKIE)?.value;
  if (hasLocale(fromCookie)) return fromCookie;
  return negotiateLocale(request.headers.get("accept-language"));
}

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const firstSegment = pathname.split("/")[1];

  if (!hasLocale(firstSegment)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${pickLocale(request)}${pathname === "/" ? "" : pathname}`;
    return NextResponse.redirect(url);
  }

  // Revisión rápida: sin cookie no entra al panel. La verificación real se hace en cada página.
  const isPanel = pathname === `/${firstSegment}/panel` || pathname.startsWith(`/${firstSegment}/panel/`);
  if (isPanel && !request.cookies.has(SESSION_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = `/${firstSegment}/ingresar`;
    url.search = `?next=${encodeURIComponent(pathname)}`;
    return NextResponse.redirect(url);
  }

  const response = NextResponse.next();
  if (request.cookies.get(LOCALE_COOKIE)?.value !== firstSegment) {
    response.cookies.set(LOCALE_COOKIE, firstSegment, {
      path: "/",
      sameSite: "lax",
      maxAge: YEAR_SECONDS,
    });
  }
  return response;
}

export const config = {
  matcher: ["/((?!api|_next|.*\\..*).*)"],
};
