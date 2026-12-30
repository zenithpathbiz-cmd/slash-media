import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";

export async function GET() {
  const s = await getSession();
  if (!s || !s.permissions.has("subscribers.view")) return new NextResponse("Forbidden", { status: 403 });
  const { data } = await s.db.from("newsletter_subscribers").select("email,language_code,status,consent_at,created_at").neq("status", "unsubscribed").order("created_at");
  const esc = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const csv = ["email,edition,status,consent_at,created_at", ...(data ?? []).map((r) => [r.email, r.language_code, r.status, r.consent_at, r.created_at].map(esc).join(","))].join("\n");
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="slash-subscribers.csv"` } });
}
