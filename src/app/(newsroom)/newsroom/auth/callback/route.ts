import { NextResponse, type NextRequest } from "next/server";
import { serverClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";

/** Email confirmation and password-recovery links land here. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = request.nextUrl.searchParams.get("next") ?? "/newsroom";
  const safeNext = (next.startsWith("/newsroom") || next.startsWith("/advertiser")) && !next.startsWith("//") ? next : "/newsroom";
  // Behind a hosting proxy (Hostinger) request.url can be the internal address, so build redirects from the public site URL
  if (code) {
    const db = await serverClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/newsroom/login?link=expired", SITE_URL));
  }
  return NextResponse.redirect(new URL(safeNext, SITE_URL));
}
