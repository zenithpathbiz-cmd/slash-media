import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { CreativeUpload } from "@/components/newsroom/CreativeUpload";
import { requireNewsroom } from "@/lib/auth";
import { CAMPAIGN_STATUS, PRICING_MODELS, SLOTS, label, rupees, ist } from "@/lib/commerce";
import { LANGUAGE_NAMES } from "@/lib/reporters";
import { reviewCreative, setCampaignStatus, staffUpdateCampaign } from "../actions";

const d10 = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);

export default async function CampaignPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { db, uid } = await requireNewsroom("ads.manage");
  const [{ data: c }, { data: creatives }, { data: districts }, { data: cats }] = await Promise.all([
    db.from("ad_campaigns").select("*, account:crm_accounts(id,name)").eq("id", id).maybeSingle(),
    db.from("ad_creatives").select("*, stats:ad_stats_daily(day,impressions,clicks)").eq("campaign_id", id).order("created_at"),
    db.from("geographic_locations").select("id,names").eq("level", "district").order("slug"),
    db.from("categories").select("id,slug,names").order("sort_order"),
  ]);
  if (!c) notFound();
  type St = { day: string; impressions: number; clicks: number };
  const all = (creatives ?? []).flatMap((x) => (x.stats ?? []) as St[]);
  const imp = all.reduce((t, s) => t + Number(s.impressions), 0), clk = all.reduce((t, s) => t + Number(s.clicks), 0);
  const byDay = Object.entries(all.reduce<Record<string, [number, number]>>((m, s) => { const v = m[s.day] ?? [0, 0]; m[s.day] = [v[0] + Number(s.impressions), v[1] + Number(s.clicks)]; return m; }, {})).sort(([a], [b]) => b.localeCompare(a));
  const f = "mt-1 w-full rounded border-2 px-2 py-2 text-sm";
  const acc = c.account as { id: string; name: string } | null;
  const chips = (name: string, opts: [string, string][], sel: string[]) => (
    <div className="flex max-h-40 flex-wrap gap-1.5 overflow-y-auto">{opts.map(([v, l]) => (
      <label key={v} className="flex items-center gap-1 rounded-full border px-2 py-1 text-xs has-checked:border-red has-checked:bg-red/5"><input type="checkbox" name={name} value={v} defaultChecked={sel.includes(v)} className="accent-red" />{l}</label>))}</div>);
  return (
    <>
      <PageTitle action={<Link href="/newsroom/ads" className="text-sm underline">← Campaigns</Link>}>{c.name}</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className={`rounded px-2 py-1 text-xs font-bold ${CAMPAIGN_STATUS[c.status]}`}>{c.status.replace("_", " ")}</span>
        <span className="text-sm">Client: {acc && <Link href={`/newsroom/crm/accounts/${acc.id}`} className="underline">{acc.name}</Link>}</span>
        <span className="text-sm">{imp.toLocaleString("en-IN")} views · {clk.toLocaleString("en-IN")} clicks · CTR {imp ? ((clk / imp) * 100).toFixed(2) : "0.00"}%</span>
        <a href={`/newsroom/ads/${c.id}/report`} className="text-sm font-bold text-red underline">Download report (CSV)</a>
        <Link href={`/newsroom/finance/invoices?new=${acc?.id}&campaign=${c.id}`} className="text-sm underline">Create quotation / invoice</Link>
      </div>
      {c.reject_reason && <p className="mb-4 rounded bg-red/10 p-3 text-sm">Reason given: {c.reject_reason}</p>}
      <div className="mb-6 flex flex-wrap gap-2">
        {(["pending_approval", "draft", "paused", "rejected"].includes(c.status)) && <form action={setCampaignStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="active" /><button className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-bold text-white">{c.status === "paused" ? "Resume" : "Approve & go live"}</button></form>}
        {c.status === "active" && <form action={setCampaignStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="paused" /><button className="rounded-full bg-blue-600 px-4 py-2 text-sm font-bold text-white">Pause</button></form>}
        {["active", "paused"].includes(c.status) && <form action={setCampaignStatus}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="completed" /><button className="rounded-full border-2 border-ink px-4 py-2 text-sm font-bold">Mark completed</button></form>}
        {c.status === "pending_approval" && <form action={setCampaignStatus} className="flex gap-1"><input type="hidden" name="id" value={c.id} /><input type="hidden" name="status" value="rejected" /><input name="reason" required placeholder="Reason" className="rounded border-2 px-2 text-sm" /><button className="rounded-full border-2 border-red px-4 py-2 text-sm font-bold text-red">Reject</button></form>}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <form action={staffUpdateCampaign} className="grid gap-3 rounded-lg bg-white p-5 shadow-sm sm:grid-cols-2">
          <h2 className="font-black uppercase sm:col-span-2">Booking & targeting</h2>
          <input type="hidden" name="id" value={c.id} />
          <label className="text-sm font-semibold sm:col-span-2">Name<input name="name" defaultValue={c.name} className={f} /></label>
          <label className="text-sm font-semibold">Pricing<select name="pricing_model" defaultValue={c.pricing_model} className={f}>{PRICING_MODELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label className="text-sm font-semibold">Agreed rate (₹)<input name="rate" defaultValue={c.rate_paise / 100 || ""} inputMode="decimal" className={f} /></label>
          <label className="text-sm font-semibold">Start<input type="date" name="start" defaultValue={d10(c.start_at)} className={f} /></label>
          <label className="text-sm font-semibold">End<input type="date" name="end" defaultValue={d10(c.end_at)} className={f} /></label>
          <label className="text-sm font-semibold">Budget (₹)<input name="budget" defaultValue={c.budget_paise / 100 || ""} inputMode="decimal" className={f} /></label>
          <label className="text-sm font-semibold">Max views per reader per day<input name="frequency_cap" type="number" min="0" max="50" defaultValue={c.frequency_cap} className={f} /></label>
          <label className="text-sm font-semibold">Stop after views<input name="impression_limit" type="number" min="0" defaultValue={c.impression_limit ?? ""} className={f} /></label>
          <label className="text-sm font-semibold">Stop after clicks<input name="click_limit" type="number" min="0" defaultValue={c.click_limit ?? ""} className={f} /></label>
          <div className="text-sm font-semibold sm:col-span-2">Language editions (none = all){chips("languages", Object.entries(LANGUAGE_NAMES), c.languages)}</div>
          <div className="text-sm font-semibold sm:col-span-2">Districts (none = everywhere){chips("location_ids", (districts ?? []).map((x) => [x.id, (x.names as Record<string, string>).hi]), c.location_ids)}</div>
          <div className="text-sm font-semibold sm:col-span-2">Categories (none = all){chips("category_ids", (cats ?? []).map((x) => [x.id, (x.names as Record<string, string>).hi ?? x.slug]), c.category_ids)}</div>
          <div className="text-sm font-semibold sm:col-span-2">Devices (none = all){chips("devices", [["mobile", "Mobile"], ["desktop", "Desktop"]], c.devices)}</div>
          <label className="text-sm font-semibold sm:col-span-2">Notes<textarea name="notes" rows={2} defaultValue={c.notes ?? ""} className={f} /></label>
          <p className="text-xs text-gray-500 sm:col-span-2">Pricing: {label(PRICING_MODELS, c.pricing_model)} {rupees(c.rate_paise)} · runs {ist(c.start_at)} – {ist(c.end_at)}</p>
          <button className="rounded-full bg-ink px-5 py-2 font-bold text-white sm:col-span-2">Save</button>
        </form>
        <div className="space-y-4">
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-black uppercase">Creatives</h2>
            <ul className="space-y-3">{(creatives ?? []).map((cr) => (
              <li key={cr.id} className="rounded border p-3 text-sm">
                <div className="flex gap-3">
                  {cr.image_url ? <img src={cr.image_url} alt={cr.alt ?? ""} className="h-20 w-32 rounded object-contain bg-soft" /> /* eslint-disable-line @next/next/no-img-element */
                    : cr.video_url ? <video src={cr.video_url} className="h-20 w-32 rounded bg-ink" muted /> : <span className="flex h-20 w-32 items-center justify-center rounded bg-soft text-xs">text ad</span>}
                  <div className="min-w-0"><p className="font-bold">{label(SLOTS, cr.slot)} <span className={`ms-1 rounded px-1.5 text-xs ${cr.status === "approved" ? "bg-emerald-100" : cr.status === "rejected" ? "bg-red text-white" : "bg-amber-100"}`}>{cr.status}</span></p>
                    {cr.headline && <p>{cr.headline}</p>}<a href={cr.click_url} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-xs text-red underline">{cr.click_url}</a></div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {cr.status !== "approved" && <form action={reviewCreative}><input type="hidden" name="id" value={cr.id} /><input type="hidden" name="campaign_id" value={c.id} /><input type="hidden" name="status" value="approved" /><button className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">Approve</button></form>}
                  {cr.status !== "rejected" && <form action={reviewCreative} className="flex gap-1"><input type="hidden" name="id" value={cr.id} /><input type="hidden" name="campaign_id" value={c.id} /><input type="hidden" name="status" value="rejected" /><input name="reason" required placeholder="Reason" className="w-28 rounded border px-1 text-xs" /><button className="rounded-full border border-red px-3 py-1 text-xs font-bold text-red">Reject</button></form>}
                </div>
              </li>))}
              {!creatives?.length && <li className="text-sm text-gray-500">No creatives yet.</li>}
            </ul>
            <details className="mt-3"><summary className="cursor-pointer text-sm font-bold text-red">+ Add creative</summary><div className="mt-2"><CreativeUpload uid={uid} campaignId={c.id} /></div></details>
            <p className="mt-3 text-xs text-gray-500">Every ad is shown with an “Advertisement / विज्ञापन” label. Check creatives for misleading claims, political or prohibited content before approving.</p>
          </section>
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-2 font-black uppercase">Daily performance</h2>
            <table className="w-full text-sm"><thead className="text-left text-xs uppercase"><tr><th>Day</th><th>Views</th><th>Clicks</th><th>CTR</th></tr></thead>
              <tbody>{byDay.slice(0, 31).map(([d, [i, k]]) => <tr key={d} className="border-t"><td className="py-1">{d}</td><td>{i}</td><td>{k}</td><td>{i ? ((k / i) * 100).toFixed(2) : "0.00"}%</td></tr>)}</tbody></table>
            {!byDay.length && <p className="text-sm text-gray-500">No views yet.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
