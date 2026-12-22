import { NextResponse, type NextRequest } from "next/server";
import { LOCALE_COOKIE, isLocale, pickLocaleFromHeader } from "@/lib/i18n/config";

/**
 * Dil yönlendirmesi: Kullanıcıya görünen URL'ler dil öneki taşımaz (/create, /h/abc).
 * İstek, çerezdeki tercih → Accept-Language → Türkçe sırasıyla seçilen dile
 * içeride `/{lang}/...` olarak yeniden yazılır.
 *
 * Açık önekli bir bağlantı (/en/create) dili çereze yazar ve önek olmadan
 * aynı sayfaya yönlendirir.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1];

  // Paylaşım görselleri (/tr/opengraph-image, /tr/h/<slug>/opengraph-image) botlar tarafından doğrudan
  // istenir: yönlendirme ve dil çerezi olmadan olduğu gibi sunulur.
  if (isLocale(first) && /\/(opengraph|twitter)-image(?:-[\w]+)?$/.test(pathname)) {
    return NextResponse.next();
  }

  if (isLocale(first)) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(first.length + 1) || "/";
    const res = NextResponse.redirect(url);
    res.cookies.set(LOCALE_COOKIE, first, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
    return res;
  }

  const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
  const locale = isLocale(cookieLocale)
    ? cookieLocale
    : pickLocaleFromHeader(request.headers.get("accept-language"));

  const url = request.nextUrl.clone();
  url.pathname = `/${locale}${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

export const config = {
  matcher: [
    // API, Next iç dosyaları, uzantılı statik dosyalar ve /teslime (public/teslime içindeki tek sayfalık hediye) hariç her şey.
    "/((?!api|_next|teslime(?:/|$)|.*\\.[\\w]+$).*)",
  ],
};

