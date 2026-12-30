import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { EXPENSE_CATEGORIES, PAY_IN_METHODS, label, rupees, ist } from "@/lib/commerce";
import { todayIST } from "@/lib/time";
import { addExpense, deleteExpense } from "../actions";

export default async function Expenses({ searchParams }: { searchParams: Promise<{ error?: string; cat?: string }> }) {
  const sp = await searchParams;
  const { db, permissions } = await requireNewsroom("finance.view");
  let q = db.from("expenses").select("*").order("spent_on", { ascending: false }).limit(500);
  if (sp.cat) q = q.eq("category", sp.cat);
  const { data } = await q;
  const total = (data ?? []).reduce((t, e) => t + e.amount_paise + e.gst_paise, 0);
  const f = "w-full rounded border-2 px-2 py-2 text-sm";
  return (
    <>
      <PageTitle action={<Link prefetch={false} href="/newsroom/finance/export/expenses" className="text-sm underline">Export CSV</Link>}>Expenses</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      {permissions.has("finance.manage") && (
        <form action={addExpense} className="mb-6 grid gap-2 rounded-lg bg-white p-5 shadow-sm md:grid-cols-4">
          <input type="date" name="spent_on" defaultValue={todayIST()} className={f} aria-label="Date" />
          <select name="category" className={f}>{EXPENSE_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input name="vendor" placeholder="Paid to (vendor)" className={f} />
          <input name="description" required placeholder="What for" className={f} />
          <input name="amount" required inputMode="decimal" placeholder="Amount ₹ (before GST)" className={f} />
          <input name="gst" inputMode="decimal" placeholder="GST ₹ (if any)" className={f} />
          <select name="payment_method" className={f}><option value="">Paid by…</option>{PAY_IN_METHODS.filter(([v]) => v !== "card" || true).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <input name="reference" placeholder="Bill / UTR no." className={f} />
          <button className="rounded-full bg-red px-5 py-2 font-bold text-white md:col-span-4">Add expense</button>
        </form>)}
      <p className="mb-2 text-sm">Showing {data?.length ?? 0} · total {rupees(total)}</p>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm"><thead className="bg-soft text-left text-xs uppercase"><tr><th className="p-3">Date</th><th className="p-3">Category</th><th className="p-3">Details</th><th className="p-3 text-end">Amount</th><th className="p-3 text-end">GST</th><th /></tr></thead>
          <tbody className="divide-y">{(data ?? []).map((e) => (
            <tr key={e.id}><td className="p-3">{ist(e.spent_on)}</td><td className="p-3">{label(EXPENSE_CATEGORIES, e.category)}</td><td className="p-3">{e.description}{e.vendor && <span className="text-gray-500"> · {e.vendor}</span>}{e.reference && <span className="text-xs text-gray-500"> · {e.reference}</span>}</td>
              <td className="p-3 text-end">{rupees(e.amount_paise)}</td><td className="p-3 text-end">{rupees(e.gst_paise)}</td>
              <td className="p-3">{permissions.has("finance.manage") && <form action={deleteExpense}><input type="hidden" name="id" value={e.id} /><button className="text-xs text-red underline">delete</button></form>}</td></tr>))}</tbody></table>
        {!data?.length && <p className="p-8 text-center text-gray-500">No expenses recorded.</p>}
      </div>
    </>
  );
}
