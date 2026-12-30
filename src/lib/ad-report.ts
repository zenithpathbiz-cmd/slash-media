import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { csv, label, SLOTS } from "./commerce";

/** CSV of daily views and clicks per creative; RLS decides who may read it. */
export async function campaignReport(db: SupabaseClient, id: string) {
  const { data: c } = await db.from("ad_campaigns").select("name").eq("id", id).maybeSingle();
  if (!c) return new Response("Not found", { status: 404 });
  const { data } = await db.from("ad_creatives").select("id,slot,headline,stats:ad_stats_daily(day,impressions,clicks)").eq("campaign_id", id);
  const rows: (string | number)[][] = [["Campaign", "Day", "Placement", "Creative", "Views", "Clicks", "CTR %"]];
  for (const cr of data ?? []) for (const s of (cr.stats ?? []) as { day: string; impressions: number; clicks: number }[])
    rows.push([c.name, s.day, label(SLOTS, cr.slot), cr.headline ?? cr.id.slice(0, 8), s.impressions, s.clicks, s.impressions ? ((s.clicks / s.impressions) * 100).toFixed(2) : "0.00"]);
  rows.sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  return new Response(csv(rows), { headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="campaign-report-${id.slice(0, 8)}.csv"` } });
}
