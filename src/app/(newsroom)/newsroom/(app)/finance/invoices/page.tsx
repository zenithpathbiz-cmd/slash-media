import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { DOC_STATUS, DOC_TYPES, REVENUE_SOURCES, label, rupees, ist } from "@/lib/commerce";
import { todayIST } from "@/lib/time";
import { createDocument } from "../actions";

export default async function Invoices({ searchParams }: { searchParams: Promise<{ type?: string; status?: string; new?: string; campaign?: string; error?: string }> }) {
  const sp = await searchParams;
  const { db, permissions } = await requireNewsroom("finance.view");
  let q = db.from("invoices").select("id,number,doc_type,status,issue_date,due_date,total_paise,paid_paise,account:crm_accounts(name)").order("created_at", { ascending: false }).limit(300);
  if (sp.type) q = q.eq("doc_type", sp.type);
  if (sp.status) q = q.eq("status", sp.status);
  const [{ data }, { data: accounts }, { data: campaigns }] = await Promise.all([
    q, db.from("crm_accounts").select("id,name").order("name").limit(500),
    sp.new ? db.from("ad_campaigns").select("id,name").eq("account_id", sp.new).order("start_at", { ascending: false }) : Promise.resolve({ data: [] as { id: string; name: string }[] }),
  ]);
  const today = todayIST();
  const f = "w-full rounded border-2 px-2 py-2 text-sm";
  const chip = (k: string, v: string | undefined, text: string, href: string) => <Link key={text} href={href} className={`rounded-full px-3 py-1 text-sm font-bold ${k === v ? "bg-ink text-white" : "bg-white"}`}>{text}</Link>;
  return (
    <>
      <PageTitle action={<div className="flex gap-2 text-sm"><Link prefetch={false} href="/newsroom/finance/export/invoices" className="underline">Export invoices CSV</Link><Link prefetch={false} href="/newsroom/finance/export/payments" className="underline">Payments CSV</Link></div>}>Quotations & invoices</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      <nav className="mb-2 flex flex-wrap gap-2">{chip("", sp.type ?? "", "All", "?")}{DOC_TYPES.map(([k, l]) => chip(k, sp.type, l, `?type=${k}`))}</nav>
      <nav className="mb-4 flex flex-wrap gap-2 text-xs">{Object.keys(DOC_STATUS).map((st) => <Link key={st} href={`?${sp.type ? `type=${sp.type}&` : ""}status=${st}`} className={`rounded px-2 py-1 ${sp.status === st ? "bg-red text-white" : "bg-white"}`}>{st.replace("_", " ")}</Link>)}</nav>
      {permissions.has("finance.manage") && (
        <details className="mb-4 rounded-lg bg-white p-5 shadow-sm" open={!!sp.new}>
          <summary className="cursor-pointer font-black uppercase">+ New document</summary>
          <form action={createDocument} className="mt-4 grid gap-3 md:grid-cols-4">
            <select name="doc_type" className={f}>{DOC_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            <select name="account_id" required defaultValue={sp.new ?? ""} className={`${f} md:col-span-2`}><option value="">Client…</option>{(accounts ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
            <select name="revenue_source" className={f}>{REVENUE_SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
            {!!campaigns?.length && <select name="campaign_id" defaultValue={sp.campaign ?? ""} className={`${f} md:col-span-2`}><option value="">— Campaign (optional) —</option>{campaigns.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>}
            <label className="text-xs text-gray-600">Date<input type="date" name="issue_date" defaultValue={today} className={f} /></label>
            <button className="self-end rounded-full bg-red px-5 py-2 font-bold text-white">Create & add items</button>
          </form>
        </details>)}
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm"><thead className="bg-soft text-left text-xs uppercase"><tr><th className="p-3">Number</th><th className="p-3">Client</th><th className="p-3">Date</th><th className="p-3 text-end">Total</th><th className="p-3 text-end">Balance</th><th className="p-3">Status</th></tr></thead>
          <tbody className="divide-y">{(data ?? []).map((d) => {
            const overdue = d.doc_type === "tax_invoice" && d.due_date && d.due_date < today && ["sent", "accepted", "partially_paid"].includes(d.status);
            return (
              <tr key={d.id}><td className="p-3"><Link href={`/newsroom/finance/invoices/${d.id}`} className="font-mono font-bold hover:text-red">{d.number}</Link><p className="text-xs text-gray-500">{label(DOC_TYPES, d.doc_type)}</p></td>
                <td className="p-3">{(d.account as unknown as { name: string } | null)?.name}</td><td className="p-3">{ist(d.issue_date)}</td>
                <td className="p-3 text-end">{rupees(d.total_paise)}</td><td className="p-3 text-end">{d.doc_type === "quotation" ? "—" : rupees(d.total_paise - d.paid_paise)}</td>
                <td className="p-3"><span className={`rounded px-2 py-0.5 text-xs font-bold ${DOC_STATUS[d.status]}`}>{d.status.replace("_", " ")}</span>{overdue && <span className="ms-1 text-xs font-bold text-red">overdue</span>}</td></tr>);
          })}</tbody></table>
        {!data?.length && <p className="p-8 text-center text-gray-500">No documents yet.</p>}
      </div>
    </>
  );
}
