import { timingSafeEqual } from "node:crypto";
import { runOutsource } from "@/lib/ai/outsource";

// News Outsource Agent, called by Vercel Cron (daily on Hobby) and the GitHub Actions schedule
// (.github/workflows/news-desk.yml, every 30 minutes). Both send "Authorization: Bearer $CRON_SECRET".
export const maxDuration = 300;
export const dynamic = "force-dynamic";

function authorised(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret}`);
  return given.length === want.length && timingSafeEqual(given, want);
}

export async function GET(request: Request) {
  if (!authorised(request)) return Response.json({ ok: false, error: "unauthorised" }, { status: 401 });
  const summary = await runOutsource({ budgetMs: 270_000 });
  return Response.json(summary, { status: summary.ok ? 200 : 503 });
}
