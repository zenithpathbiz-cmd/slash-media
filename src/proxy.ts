import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";

const LANGS = ["bho", "mai", "mag", "anp", "bajjika", "hi", "en", "ur"];

/** First visit: pick the edition from the browser's languages (vjk = Bajjika), else Hindi. */
function fromBrowser(header: string | null): string {
  const prefs = (header ?? "").split(",").map((p) => p.split(";")[0].trim().toLowerCase().split("-")[0]);
  for (const p of prefs) {
    const code = p === "vjk" ? "bajjika" : p;
    if (LANGS.includes(code)) return code;
  }
  return "hi";
}

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // "/" -> the reader's saved edition, else Hindi
  if (pathname === "/") {
    const saved = request.cookies.get("slash_lang")?.value;
    const lang = saved && LANGS.includes(saved) ? saved : fromBrowser(request.headers.get("accept-language"));
    return NextResponse.redirect(new URL(`/${lang}`, request.url));
  }

  // Keep Supabase auth cookies fresh for the newsroom
  if (pathname.startsWith("/newsroom") || pathname.startsWith("/advertiser")) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return NextResponse.next();
    let response = NextResponse.next({ request });
    const supabase = createServerClient(url, key, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    });
    const { data } = await supabase.auth.getClaims();
    const isPublic = ["/newsroom/login", "/newsroom/auth", "/newsroom/forgot", "/advertiser/login"].some((p) => pathname.startsWith(p));
    if (!data?.claims && !isPublic) {
      return NextResponse.redirect(new URL(pathname.startsWith("/advertiser") ? "/advertiser/login" : "/newsroom/login", request.url));
    }
    return response;
  }

  // Remember the edition the reader chose
  const first = pathname.split("/")[1];
  if (LANGS.includes(first) && request.cookies.get("slash_lang")?.value !== first) {
    const res = NextResponse.next();
    res.cookies.set("slash_lang", first, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
    return res;
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api|.*\\.(?:png|jpg|jpeg|svg|webp|ico|xml|txt|webmanifest)$).*)"],
};
