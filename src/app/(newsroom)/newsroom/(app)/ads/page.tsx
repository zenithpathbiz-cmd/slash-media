import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { CAMPAIGN_STATUS, PRICING_MODELS, SLOTS, ist, label, rupees, type RateCard } from "@/lib/commerce";
import { saveRateCard, staffCreateCampaign } from "./actions";

const TABS = ["pending_approval", "active", "paused", "draft", "completed", "rejected"];

export default async function Ads({ searchParams }: { searchParams: Promise<{ status?: string; tab?: string; new?: string; error?: string; saved?: string }> }) {
  const sp = await searchParams;
  const { db } = await requireNewsroom("ads.manage");
  const status = sp.status ?? "pending_approval";
  const [{ data: rows }, { data: all }, { data: accounts }, { data: card }] = await Promise.all([
    db.from("ad_campaigns").select("id,name,status,pricing_model,rate_paise,start_at,end_at,account:crm_accounts(name),creatives:ad_creatives(id,status)").eq("status", status).order("start_at").limit(200),
    db.from("ad_campaigns").select("status"),
    db.from("crm_accounts").select("id,name").eq("is_active", true).order("name").limit(500),
    db.from("site_settings").select("value").eq("key", "ad_rate_card").maybeSingle(),
  ]);
  const n: Record<string, number> = {};
  (all ?? []).forEach((r) => { n[r.status] = (n[r.status] ?? 0) + 1; });
  const rc = (card?.value ?? null) as RateCard | null;
  const f = "w-full rounded border-2 px-2 py-2 text-sm";
  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageTitle>Advertising</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        {TABS.map((s) => <Link key={s} href={`?status=${s}`} className={`rounded-full px-4 py-1.5 font-bold ${sp.tab !== "rates" && s === status ? "bg-ink text-white" : "bg-white"}`}>{s.replace("_", " ")} ({n[s] ?? 0})</Link>)}
        <Link href="?tab=rates" className={`rounded-full px-4 py-1.5 font-bold ${sp.tab === "rates" ? "bg-red text-white" : "bg-white"}`}>Rate card</Link>
      </nav>
      {sp.tab === "rates" ? (
        <form action={saveRateCard} className="rounded-lg bg-white p-5 shadow-sm">
          {sp.saved && <p className="mb-3 rounded bg-emerald-50 p-2 text-sm">Rate card saved. Advertisers see these as estimates.</p>}
          <p className="mb-3 text-sm text-gray-600">Prices before GST. Leave 0 to show “price on request”. Advertisers see an estimate; the final price is set on each campaign.</p>
          <table className="w-full text-sm"><thead className="text-left text-xs uppercase"><tr><th className="p-2">Placement</th><th className="p-2">Per day (₹)</th><th className="p-2">CPM — per 1,000 views (₹)</th></tr></thead>
            <tbody>{SLOTS.map(([k, name, size]) => (
              <tr key={k} className="border-t"><td className="p-2">{name} <span className="text-xs text-gray-500">{size}</span></td>
                <td className="p-2"><input name={`${k}_day`} inputMode="decimal" defaultValue={((rc?.slots?.[k]?.per_day_paise ?? 0) / 100) || ""} className={f} /></td>
                <td className="p-2"><input name={`${k}_cpm`} inputMode="decimal" defaultValue={((rc?.slots?.[k]?.cpm_paise ?? 0) / 100) || ""} className={f} /></td></tr>))}
            </tbody></table>
          <label className="mt-3 block text-sm font-semibold">GST rate %<select name="gst_rate" defaultValue={String(rc?.gst_rate ?? 18)} className="ms-2 rounded border-2 px-2 py-1"><option>18</option><option>12</option><option>5</option><option>0</option></select></label>
          <button className="mt-4 rounded-full bg-ink px-6 py-2 font-bold text-white">Save rate card</button>
        </form>
      ) : (
        <>
          <div className="space-y-3">
            {(rows ?? []).map((c) => {
              const cr = (c.creatives ?? []) as { status: string }[];
              return (
                <article key={c.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-4 shadow-sm">
                  <div><Link href={`/newsroom/ads/${c.id}`} className="font-bold hover:text-red">{c.name}</Link>
                    <p className="text-sm text-gray-600">{(c.account as unknown as { name: string } | null)?.name} · {ist(c.start_at)} – {ist(c.end_at)} · {label(PRICING_MODELS, c.pricing_model)} {c.rate_paise ? rupees(c.rate_paise) : ""}</p>
                    <p className="text-xs text-gray-500">{cr.length} creatives · {cr.filter((x) => x.status === "pending").length} waiting review</p></div>
                  <span className={`rounded px-2 py-0.5 text-xs font-bold ${CAMPAIGN_STATUS[c.status]}`}>{c.status.replace("_", " ")}</span>
                </article>);
            })}
            {!rows?.length && <p className="rounded-lg bg-white p-8 text-center text-gray-500">No campaigns {status.replace("_", " ")}.</p>}
          </div>
          <details className="mt-6 rounded-lg bg-white p-5 shadow-sm" open={!!sp.new}>
            <summary className="cursor-pointer font-black uppercase">+ Book a campaign for a client</summary>
            <form action={staffCreateCampaign} className="mt-4 grid gap-3 md:grid-cols-3">
              <select name="account_id" required defaultValue={sp.new ?? ""} className={f}><option value="">Client…</option>{(accounts ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
              <input name="name" required minLength={3} placeholder="Campaign name" className={`${f} md:col-span-2`} />
              <select name="pricing_model" className={f}>{PRICING_MODELS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              <input name="rate" inputMode="decimal" placeholder="Agreed rate ₹" className={f} /><input name="budget" inputMode="decimal" placeholder="Budget ₹ (optional)" className={f} />
              <label className="text-xs text-gray-600">Start<input type="date" name="start" required defaultValue={today} className={f} /></label>
              <label className="text-xs text-gray-600">End<input type="date" name="end" required className={f} /></label>
              <button className="self-end rounded-full bg-red px-5 py-2 font-bold text-white">Create</button>
            </form>
            {!accounts?.length && <p className="mt-2 text-sm text-gray-500">Create the client in <Link href="/newsroom/crm?tab=accounts" className="underline">CRM</Link> first.</p>}
          </details>
        </>
      )}
    </>
  );
}
