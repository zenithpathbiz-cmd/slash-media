import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireAdvertiser } from "@/lib/advertiser";
import { CAMPAIGN_STATUS, DOC_STATUS, DOC_TYPES, label, rupees, ist } from "@/lib/commerce";

export default async function AdvertiserHome() {
  const { db, accountId } = await requireAdvertiser();
  const [{ data: camps }, { data: docs }] = await Promise.all([
    db.from("ad_campaigns").select("id,name,status,start_at,end_at,creatives:ad_creatives(id,stats:ad_stats_daily(impressions,clicks))").eq("account_id", accountId).order("start_at", { ascending: false }),
    db.from("invoices").select("id,number,doc_type,status,total_paise,paid_paise,issue_date").eq("account_id", accountId).order("issue_date", { ascending: false }).limit(10),
  ]);
  type Cr = { stats: { impressions: number; clicks: number }[] };
  const totals = (c: { creatives: unknown }) => ((c.creatives ?? []) as Cr[]).flatMap((x) => x.stats ?? []).reduce((t, s) => [t[0] + Number(s.impressions), t[1] + Number(s.clicks)], [0, 0]);
  const due = (docs ?? []).filter((d) => d.doc_type !== "quotation" && ["sent", "accepted", "partially_paid"].includes(d.status)).reduce((t, d) => t + d.total_paise - d.paid_paise, 0);
  const allT = (camps ?? []).map(totals).reduce((t, x) => [t[0] + x[0], t[1] + x[1]], [0, 0]);
  return (
    <>
      <PageTitle action={<Link href="/advertiser/campaigns/new" className="rounded-full bg-red px-5 py-2.5 font-bold text-white">+ New campaign</Link>}>Your advertising</PageTitle>
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Live campaigns", (camps ?? []).filter((c) => c.status === "active").length], ["Total views", allT[0].toLocaleString("en-IN")], ["Total clicks", allT[1].toLocaleString("en-IN")], ["Amount due", rupees(due)]].map(([l, v]) => (
          <div key={l as string} className="rounded-lg border-b-4 border-red bg-white p-4 shadow-sm"><p className="text-2xl font-black">{v}</p><p className="text-xs text-gray-600">{l}</p></div>))}
      </div>
      <section className="rounded-lg bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-black uppercase">Campaigns</h2>
        <ul className="divide-y">{(camps ?? []).map((c) => { const [i, k] = totals(c); return (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div><Link href={`/advertiser/campaigns/${c.id}`} className="font-bold hover:text-red">{c.name}</Link><p className="text-xs text-gray-500">{ist(c.start_at)} – {ist(c.end_at)} · {i.toLocaleString("en-IN")} views · {k} clicks</p></div>
            <span className={`rounded px-2 py-0.5 text-xs font-bold ${CAMPAIGN_STATUS[c.status]}`}>{c.status === "pending_approval" ? "waiting for approval" : c.status.replace("_", " ")}</span>
          </li>); })}
          {!camps?.length && <li className="py-8 text-center text-gray-500">No campaigns yet. Create your first one — it takes 2 minutes.</li>}
        </ul>
      </section>
      <section className="mt-6 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex justify-between font-black uppercase">Quotations & invoices <Link href="/advertiser/invoices" className="text-sm normal-case text-red underline">All</Link></h2>
        <ul className="space-y-1 text-sm">{(docs ?? []).map((d) => <li key={d.id} className="flex justify-between gap-2"><Link href={`/advertiser/invoices/${d.id}`} className="underline">{d.number} <span className="text-gray-500">({label(DOC_TYPES, d.doc_type)})</span></Link><span>{rupees(d.total_paise)} <span className={`rounded px-1.5 text-xs font-bold ${DOC_STATUS[d.status]}`}>{d.status.replace("_", " ")}</span></span></li>)}</ul>
        {!docs?.length && <p className="text-sm text-gray-500">Nothing yet.</p>}
      </section>
    </>
  );
}
