import { NextResponse } from "next/server";
import { publicClient } from "@/lib/supabase/public";
import { SITE_URL } from "@/lib/env";

/** Counts the click, then sends the reader to the advertiser. Unknown or paused ads go home. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = publicClient();
  if (db && /^[0-9a-f-]{36}$/i.test(id)) {
    const { data } = await db.rpc("ad_click", { p_creative: id });
    if (typeof data === "string" && /^https?:\/\//.test(data)) return NextResponse.redirect(data, { status: 302, headers: { "cache-control": "no-store", "x-robots-tag": "noindex" } });
  }
  // Behind Hostinger's proxy request.url is the internal address, so use the public site URL
  return NextResponse.redirect(new URL("/", SITE_URL), 302);
}
