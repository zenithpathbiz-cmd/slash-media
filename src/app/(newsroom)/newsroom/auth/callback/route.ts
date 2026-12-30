import { NextResponse, type NextRequest } from "next/server";
import { serverClient } from "@/lib/supabase/server";

/** Email confirmation and password-recovery links land here. */
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const next = request.nextUrl.searchParams.get("next") ?? "/newsroom";
  const safeNext = next.startsWith("/newsroom") && !next.startsWith("//") ? next : "/newsroom";
  if (code) {
    const db = await serverClient();
    const { error } = await db.auth.exchangeCodeForSession(code);
    if (error) return NextResponse.redirect(new URL("/newsroom/login?link=expired", request.url));
  }
  return NextResponse.redirect(new URL(safeNext, request.url));
}
