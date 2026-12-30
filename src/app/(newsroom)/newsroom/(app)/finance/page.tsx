import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { REVENUE_SOURCES, label, rupees, ist } from "@/lib/commerce";
import { todayIST } from "@/lib/time";

type M = { month: string; revenue_paise: number; expenses_paise: number; reporter_paise: number; invoiced_paise: number };

export default async function Finance() {
  const { db, permissions } = await requireNewsroom("finance.view");
  const today = todayIST();
  const [{ data: months }, { data: open }, { data: submitted }, { data: paidInvoices }] = await Promise.all([
    db.rpc("finance_monthly", { p_months: 12 }),
    db.from("invoices").select("id,number,total_paise,paid_paise,due_date,status,account:crm_accounts(name)").eq("doc_type", "tax_invoice").in("status", ["sent", "accepted", "partially_paid"]).order("due_date"),
    db.from("payments_received").select("id,amount_paise,reference,invoice_id,invoice:invoices(number)").eq("status", "submitted").limit(20),
    db.from("invoices").select("revenue_source,paid_paise").gt("paid_paise", 0),
  ]);
  const m = (months ?? []) as M[];
  const cur = m[0] ?? { revenue_paise: 0, expenses_paise: 0, reporter_paise: 0, invoiced_paise: 0 };
  const outstanding = (open ?? []).reduce((t, i) => t + i.total_paise - i.paid_paise, 0);
  const overdue = (open ?? []).filter((i) => i.due_date && i.due_date < today);
  const bySource = Object.entries((paidInvoices ?? []).reduce<Record<string, number>>((acc, i) => { acc[i.revenue_source] = (acc[i.revenue_source] ?? 0) + Number(i.paid_paise); return acc; }, {})).sort((a, b) => b[1] - a[1]);
  const net = (x: M) => Number(x.revenue_paise) - Number(x.expenses_paise) - Number(x.reporter_paise);
  const mon = (s: string) => new Date(`${s}T00:00:00+05:30`).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  return (
    <>
      <PageTitle action={<div className="flex flex-wrap gap-2 text-sm">
        <Link href="/newsroom/finance/invoices" className="rounded-full bg-red px-4 py-2 font-bold text-white">Quotations & invoices</Link>
        <Link href="/newsroom/finance/expenses" className="rounded-full border-2 border-ink px-4 py-2 font-bold">Expenses</Link>
        <Link href="/newsroom/payments" className="rounded-full border-2 border-ink px-4 py-2 font-bold">Reporter payments</Link>
        {permissions.has("finance.manage") && <Link href="/newsroom/finance/settings" className="rounded-full border-2 border-ink px-4 py-2 font-bold">Billing settings</Link>}
      </div>}>Finance</PageTitle>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[["Received this month", rupees(cur.revenue_paise)], ["Invoiced this month", rupees(cur.invoiced_paise)], ["Expenses this month", rupees(cur.expenses_paise)],
          ["Reporter payouts this month", rupees(cur.reporter_paise)], ["Outstanding receivables", rupees(outstanding)]].map(([l, v]) => (
          <div key={l} className="rounded-lg border-b-4 border-red bg-white p-4 shadow-sm"><p className="text-xl font-black">{v}</p><p className="text-xs text-gray-600">{l}</p></div>))}
      </div>
      {!!submitted?.length && (
        <section className="mt-6 rounded-lg border-2 border-amber-400 bg-white p-5 shadow-sm">
          <h2 className="mb-2 font-black uppercase">Client payments waiting for confirmation</h2>
          <ul className="space-y-1 text-sm">{submitted.map((p) => <li key={p.id}><Link href={`/newsroom/finance/invoices/${p.invoice_id}`} className="font-bold underline">{(p.invoice as unknown as { number: string })?.number}</Link> · {rupees(p.amount_paise)} · ref {p.reference ?? "—"}</li>)}</ul>
        </section>)}
      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="rounded-lg bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="mb-3 flex justify-between font-black uppercase">Monthly summary <Link prefetch={false} href="/newsroom/finance/export/monthly" className="text-sm normal-case text-red underline">CSV</Link></h2>
          <div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs uppercase"><tr><th className="py-1">Month</th><th>Received</th><th>Expenses</th><th>Reporters</th><th>Net</th><th>Invoiced</th></tr></thead>
            <tbody>{m.map((x) => (
              <tr key={x.month} className="border-t"><td className="py-1.5">{mon(x.month)}</td><td>{rupees(x.revenue_paise)}</td><td>{rupees(x.expenses_paise)}</td><td>{rupees(x.reporter_paise)}</td>
                <td className={`font-bold ${net(x) < 0 ? "text-red" : "text-emerald-700"}`}>{rupees(net(x))}</td><td className="text-gray-500">{rupees(x.invoiced_paise)}</td></tr>))}</tbody></table></div>
          <p className="mt-3 text-xs text-gray-500">Cash basis: money received, expenses and reporter payouts in each month. Internal management report — not statutory accounts or a GST return.</p>
        </section>
        <div className="space-y-6">
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-2 font-black uppercase">Overdue invoices</h2>
            <ul className="space-y-1 text-sm">{overdue.map((i) => <li key={i.id} className="flex justify-between gap-2"><Link href={`/newsroom/finance/invoices/${i.id}`} className="underline">{i.number} · {(i.account as unknown as { name: string })?.name}</Link><span className="text-red">{rupees(i.total_paise - i.paid_paise)} · due {ist(i.due_date!)}</span></li>)}</ul>
            {!overdue.length && <p className="text-sm text-gray-500">Nothing overdue. 🎉</p>}
          </section>
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-2 font-black uppercase">Revenue by source (received)</h2>
            <ul className="space-y-1 text-sm">{bySource.map(([k, v]) => <li key={k} className="flex justify-between"><span>{label(REVENUE_SOURCES, k)}</span><strong>{rupees(v)}</strong></li>)}</ul>
            {!bySource.length && <p className="text-sm text-gray-500">No payments yet.</p>}
          </section>
        </div>
      </div>
    </>
  );
}
