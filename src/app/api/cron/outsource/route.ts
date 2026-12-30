import { timingSafeEqual } from "node:crypto";
import { after } from "next/server";
import { startOutsource } from "@/lib/ai/outsource";

// News Outsource Agent, called by the GitHub Actions schedule (.github/workflows/news-desk.yml, every 30 min)
// and Vercel Cron. Both send "Authorization: Bearer $CRON_SECRET".
// A run takes 2–4 minutes, longer than Cloudflare lets a request stay open (100 s), so by default the route
// answers at once (202) and the run continues on the server. Each run is logged in ai_runs (AI Desk → Recent desk runs).
// Add ?wait=1 to wait for the result when the site is not behind Cloudflare.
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
  const { started, run } = startOutsource({ budgetMs: 270_000 });
  if (new URL(request.url).searchParams.get("wait") === "1") {
    const summary = await run;
    return Response.json(summary, { status: summary.ok ? 200 : 503 });
  }
  after(() => run);
  return Response.json({ ok: true, started, message: started ? "Run started" : "A run is already in progress" }, { status: 202 });
}
