import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { CreativeUpload } from "@/components/newsroom/CreativeUpload";
import { requireAdvertiser } from "@/lib/advertiser";
import { CAMPAIGN_STATUS, SLOTS, label, rupees, ist } from "@/lib/commerce";
import { pauseCampaign, requestQuote, submitCampaign } from "../../../actions";

export default async function AdvCampaign({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; created?: string; quote?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { db, uid } = await requireAdvertiser();
  const [{ data: c }, { data: creatives }] = await Promise.all([
    db.from("ad_campaigns").select("*").eq("id", id).maybeSingle(),
    db.from("ad_creatives").select("*, stats:ad_stats_daily(day,impressions,clicks)").eq("campaign_id", id).order("created_at"),
  ]);
  if (!c) notFound();
  type St = { day: string; impressions: number; clicks: number };
  const all = (creatives ?? []).flatMap((x) => (x.stats ?? []) as St[]);
  const imp = all.reduce((t, s) => t + Number(s.impressions), 0), clk = all.reduce((t, s) => t + Number(s.clicks), 0);
  const editable = ["draft", "pending_approval", "rejected"].includes(c.status);
  return (
    <>
      <PageTitle action={<Link href="/advertiser" className="text-sm underline">← Dashboard</Link>}>{c.name}</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      {sp.created && <p className="mb-4 rounded bg-emerald-50 p-3 text-sm">Campaign saved as a draft. Add your ad creatives below, then press <strong>Submit for approval</strong>.</p>}
      {sp.quote && <p className="mb-4 rounded bg-emerald-50 p-3 text-sm">Quotation requested. Our sales team will reply in Support and send the quotation to your Invoices page.</p>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className={`rounded px-2 py-1 text-xs font-bold ${CAMPAIGN_STATUS[c.status]}`}>{c.status === "pending_approval" ? "waiting for SLASH approval" : c.status.replace("_", " ")}</span>
        <span className="text-sm">{ist(c.start_at)} – {ist(c.end_at)}</span>
        <span className="text-sm">{imp.toLocaleString("en-IN")} views · {clk.toLocaleString("en-IN")} clicks · CTR {imp ? ((clk / imp) * 100).toFixed(2) : "0.00"}%</span>
        <a href={`/advertiser/campaigns/${c.id}/report`} className="text-sm font-bold text-red underline">Download report</a>
        {c.rate_paise > 0 && <span className="text-sm">Agreed price: {rupees(c.rate_paise)}</span>}
      </div>
      {c.reject_reason && <p className="mb-4 rounded bg-red/10 p-3 text-sm">SLASH: {c.reject_reason}</p>}
      <div className="mb-6 flex flex-wrap gap-2">
        {["draft", "rejected"].includes(c.status) && <form action={submitCampaign}><input type="hidden" name="id" value={c.id} /><button className="rounded-full bg-red px-5 py-2 font-bold text-white">Submit for approval</button></form>}
        {c.status === "active" && <form action={pauseCampaign}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="paused" /><button className="rounded-full border-2 border-ink px-5 py-2 font-bold">Pause</button></form>}
        {c.status === "paused" && c.approved_at && <form action={pauseCampaign}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="active" /><button className="rounded-full bg-emerald-600 px-5 py-2 font-bold text-white">Resume</button></form>}
        <form action={requestQuote} className="flex gap-1"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="name" value={c.name} />
          <input name="message" placeholder="Message (optional)" className="rounded border-2 px-2 text-sm" /><button className="rounded-full border-2 border-ink px-4 py-2 text-sm font-bold">Request quotation</button></form>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-black uppercase">Your ads</h2>
          <ul className="space-y-3">{(creatives ?? []).map((cr) => (
            <li key={cr.id} className="flex gap-3 rounded border p-3 text-sm">
              {cr.image_url ? <img src={cr.image_url} alt={cr.alt ?? ""} className="h-20 w-32 rounded bg-soft object-contain" /> /* eslint-disable-line @next/next/no-img-element */
                : cr.video_url ? <video src={cr.video_url} className="h-20 w-32 rounded bg-ink" muted /> : <span className="flex h-20 w-32 items-center justify-center rounded bg-soft text-xs">text ad</span>}
              <div><p className="font-bold">{label(SLOTS, cr.slot)}</p><p className={`text-xs font-bold ${cr.status === "approved" ? "text-emerald-700" : cr.status === "rejected" ? "text-red" : "text-amber-700"}`}>{cr.status === "pending" ? "in review" : cr.status}{cr.reject_reason && `: ${cr.reject_reason}`}</p>
                <p className="break-all text-xs text-gray-500">{cr.click_url}</p></div>
            </li>))}
            {!creatives?.length && <li className="text-sm text-gray-500">No creatives yet.</li>}
          </ul>
          {editable ? <div className="mt-4 border-t pt-4"><h3 className="mb-2 text-sm font-black uppercase">Add a creative</h3><CreativeUpload uid={uid} campaignId={c.id} /></div>
            : <p className="mt-3 text-xs text-gray-500">This campaign is live. To change ads, open a ticket in Support.</p>}
        </section>
        <section className="rounded-lg bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-black uppercase">Performance by day</h2>
          <table className="w-full text-sm"><thead className="text-left text-xs uppercase"><tr><th>Day</th><th>Views</th><th>Clicks</th></tr></thead>
            <tbody>{Object.entries(all.reduce<Record<string, [number, number]>>((m, s) => { const v = m[s.day] ?? [0, 0]; m[s.day] = [v[0] + Number(s.impressions), v[1] + Number(s.clicks)]; return m; }, {}))
              .sort(([a], [b]) => b.localeCompare(a)).slice(0, 60).map(([d, [i, k]]) => <tr key={d} className="border-t"><td className="py-1">{d}</td><td>{i}</td><td>{k}</td></tr>)}</tbody></table>
          {!all.length && <p className="text-sm text-gray-500">Numbers appear here once your ads are live.</p>}
          <p className="mt-3 text-xs text-gray-500">Targeting: {c.languages.length ? c.languages.join(", ") : "all languages"} · {c.location_ids.length ? `${c.location_ids.length} districts` : "all districts"} · {c.devices.length ? c.devices.join(", ") : "all devices"}</p>
        </section>
      </div>
    </>
  );
}
