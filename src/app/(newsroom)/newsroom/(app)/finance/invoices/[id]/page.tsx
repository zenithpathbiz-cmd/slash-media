import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/InvoiceDocument";
import { PrintButton } from "@/components/newsroom/PrintButton";
import { requireNewsroom } from "@/lib/auth";
import { DOC_STATUS, GST_STATES, PAY_IN_METHODS, REVENUE_SOURCES, label, rupees, ist } from "@/lib/commerce";
import { loadInvoice } from "@/lib/invoice-load";
import { todayIST } from "@/lib/time";
import { addItem, convertDocument, recordPayment, removeItem, reviewPayment, setDocStatus, updateDocument } from "../../actions";

export default async function InvoicePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { db, permissions } = await requireNewsroom("finance.view");
  const loaded = await loadInvoice(db, id);
  if (!loaded) notFound();
  const { inv, billing } = loaded;
  const { data: pays } = await db.from("payments_received").select("*").eq("invoice_id", id).order("created_at");
  const can = permissions.has("finance.manage");
  const editableItems = inv.status !== "cancelled" && (inv.doc_type !== "tax_invoice" || inv.status === "draft");
  const balance = inv.total_paise - inv.paid_paise;
  const f = "rounded border-2 px-2 py-1.5 text-sm";
  const btn = (status: string, text: string, tone = "bg-ink text-white") => (
    <form action={setDocStatus}><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value={status} /><button className={`rounded-full px-4 py-2 text-sm font-bold ${tone}`}>{text}</button></form>);
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center gap-2 print:hidden">
        <Link href="/newsroom/finance/invoices" className="text-sm underline">← All documents</Link>
        <span className={`rounded px-2 py-0.5 text-xs font-bold ${DOC_STATUS[inv.status]}`}>{inv.status.replace("_", " ")}</span>
        <span className="flex-1" />
        <PrintButton label="Print / Save PDF" />
      </div>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red print:hidden">{sp.error}</p>}
      {can && inv.status !== "cancelled" && (
        <div className="mb-4 flex flex-wrap gap-2 print:hidden">
          {inv.status === "draft" && btn("sent", inv.doc_type === "tax_invoice" ? "Issue invoice (locks items)" : "Mark as sent to client")}
          {inv.doc_type === "quotation" && ["draft", "sent"].includes(inv.status) && <>{btn("accepted", "Client accepted", "bg-emerald-600 text-white")}{btn("rejected", "Client rejected", "border-2 border-red text-red")}</>}
          {inv.doc_type !== "tax_invoice" && ["draft", "sent", "accepted"].includes(inv.status) && (
            <form action={convertDocument} className="flex gap-1"><input type="hidden" name="id" value={id} />
              <select name="to" className={f}>{inv.doc_type === "quotation" && <option value="proforma">→ Proforma invoice</option>}<option value="tax_invoice">→ Tax invoice</option></select>
              <button className="rounded-full border-2 border-ink px-4 text-sm font-bold">Convert</button></form>)}
          {inv.paid_paise === 0 && (
            <form action={setDocStatus} className="flex gap-1"><input type="hidden" name="id" value={id} /><input type="hidden" name="status" value="cancelled" />
              <input name="reason" required placeholder="Cancel reason" className={f} /><button className="rounded-full border-2 border-red px-4 text-sm font-bold text-red">Cancel</button></form>)}
        </div>)}
      {inv.cancel_reason && <p className="mb-4 rounded bg-soft p-3 text-sm print:hidden">Cancelled: {inv.cancel_reason}</p>}
      <div className="grid gap-6 xl:grid-cols-[1fr_22rem]">
        <InvoiceDocument inv={inv} billing={billing} />
        <aside className="space-y-4 print:hidden">
          {can && editableItems && (
            <section className="rounded-lg bg-white p-4 shadow-sm">
              <h2 className="mb-2 font-black uppercase">Items</h2>
              <ul className="mb-3 space-y-1 text-sm">{inv.items.map((it) => (
                <li key={it.id} className="flex items-center justify-between gap-2"><span className="truncate">{it.description} · {rupees(it.amount_paise)}</span>
                  <form action={removeItem}><input type="hidden" name="invoice_id" value={id} /><input type="hidden" name="item_id" value={it.id} /><button className="text-red" aria-label="Remove">×</button></form></li>))}</ul>
              <form action={addItem} className="grid gap-2">
                <input type="hidden" name="invoice_id" value={id} /><input type="hidden" name="position" value={inv.items.length + 1} />
                <input name="description" required placeholder="e.g. Sidebar banner, Hindi, 1–31 Jan" className={f} />
                <div className="grid grid-cols-3 gap-2"><input name="quantity" defaultValue="1" inputMode="decimal" aria-label="Quantity" className={f} /><input name="rate" required inputMode="decimal" placeholder="Rate ₹" className={f} />
                  <select name="gst_rate" defaultValue="18" className={f}><option>18</option><option>12</option><option>5</option><option>0</option><option>28</option></select></div>
                <input name="hsn_sac" defaultValue="998365" placeholder="SAC" className={`${f} font-mono`} />
                <button className="rounded-full bg-red py-2 text-sm font-bold text-white">Add item</button>
              </form>
              <p className="mt-2 text-xs text-gray-500">SAC 998365 = sale of internet advertising space. Confirm codes with your CA.</p>
            </section>)}
          {can && inv.status !== "cancelled" && (
            <form action={updateDocument} className="grid gap-2 rounded-lg bg-white p-4 text-sm shadow-sm">
              <h2 className="font-black uppercase">Details</h2><input type="hidden" name="id" value={id} />
              <label>Date<input type="date" name="issue_date" defaultValue={inv.issue_date} className={`${f} w-full`} /></label>
              {inv.doc_type === "tax_invoice" ? <label>Due date<input type="date" name="due_date" defaultValue={inv.due_date ?? ""} className={`${f} w-full`} /></label>
                : inv.doc_type === "quotation" ? <label>Valid until<input type="date" name="valid_until" defaultValue={inv.valid_until ?? ""} className={`${f} w-full`} /></label> : null}
              <label>Place of supply<select name="place_of_supply" defaultValue={inv.place_of_supply ?? ""} className={`${f} w-full`}><option value="">—</option>{GST_STATES.map(([c, n]) => <option key={c} value={c}>{c} · {n}</option>)}</select></label>
              <label>Revenue source<select name="revenue_source" defaultValue={inv.revenue_source} className={`${f} w-full`}>{REVENUE_SOURCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
              <label>Notes<textarea name="notes" rows={2} defaultValue={inv.notes ?? ""} className={`${f} w-full`} /></label>
              <label>Terms (blank = default)<textarea name="terms" rows={2} defaultValue={inv.terms ?? ""} className={`${f} w-full`} /></label>
              <button className="rounded-full bg-ink py-2 font-bold text-white">Save details</button>
            </form>)}
          {inv.doc_type !== "quotation" && (
            <section className="rounded-lg bg-white p-4 text-sm shadow-sm">
              <h2 className="mb-2 font-black uppercase">Payments · balance {rupees(balance)}</h2>
              <ul className="space-y-2">{(pays ?? []).map((p) => (
                <li key={p.id} className={`rounded p-2 ${p.status === "submitted" ? "bg-amber-50" : p.status === "rejected" ? "bg-gray-100 line-through" : "bg-emerald-50"}`}>
                  <p><strong>{rupees(p.amount_paise)}</strong> · {label(PAY_IN_METHODS, p.method)} · {ist(p.received_on)}</p>
                  <p className="text-xs">Ref: {p.reference ?? "—"} {p.receipt_number && `· Receipt ${p.receipt_number}`} · {p.status}{p.note && ` · ${p.note}`}</p>
                  {can && p.status === "submitted" && (
                    <div className="mt-1 flex gap-1">
                      <form action={reviewPayment}><input type="hidden" name="invoice_id" value={id} /><input type="hidden" name="payment_id" value={p.id} /><input type="hidden" name="status" value="confirmed" /><button className="rounded-full bg-emerald-600 px-3 py-1 text-xs font-bold text-white">Confirm — money received</button></form>
                      <form action={reviewPayment} className="flex gap-1"><input type="hidden" name="invoice_id" value={id} /><input type="hidden" name="payment_id" value={p.id} /><input type="hidden" name="status" value="rejected" /><input name="note" required placeholder="Why" className="w-20 rounded border px-1 text-xs" /><button className="rounded-full border border-red px-2 text-xs text-red">Reject</button></form>
                    </div>)}
                </li>))}
                {!pays?.length && <li className="text-gray-500">No payments yet.</li>}</ul>
              {can && balance > 0 && inv.status !== "draft" && inv.status !== "cancelled" && (
                <form action={recordPayment} className="mt-3 grid gap-2">
                  <input type="hidden" name="invoice_id" value={id} />
                  <div className="grid grid-cols-2 gap-2"><input name="amount" required inputMode="decimal" defaultValue={balance / 100} aria-label="Amount ₹" className={f} />
                    <select name="method" className={f}>{PAY_IN_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
                  <input name="reference" placeholder="UTR / cheque no." className={f} />
                  <input type="date" name="received_on" defaultValue={todayIST()} className={f} />
                  <button className="rounded-full bg-emerald-600 py-2 font-bold text-white">Record payment received</button>
                </form>)}
            </section>)}
        </aside>
      </div>
    </>
  );
}
