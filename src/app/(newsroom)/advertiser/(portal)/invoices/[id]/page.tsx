import Link from "next/link";
import { notFound } from "next/navigation";
import { InvoiceDocument } from "@/components/InvoiceDocument";
import { PrintButton } from "@/components/newsroom/PrintButton";
import { requireAdvertiser } from "@/lib/advertiser";
import { PAY_IN_METHODS, label, rupees, ist } from "@/lib/commerce";
import { loadInvoice } from "@/lib/invoice-load";
import { todayIST } from "@/lib/time";
import { reportPayment } from "../../../actions";

export default async function AdvInvoice({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; reported?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { db } = await requireAdvertiser();
  const loaded = await loadInvoice(db, id);
  if (!loaded) notFound();
  const { inv, billing } = loaded;
  const { data: pays } = await db.from("payments_received").select("amount_paise,method,reference,status,received_on,receipt_number").eq("invoice_id", id).order("created_at");
  const balance = inv.total_paise - inv.paid_paise - (pays ?? []).filter((p) => p.status === "submitted").reduce((t, p) => t + p.amount_paise, 0);
  const f = "rounded border-2 px-2 py-2 text-sm";
  return (
    <>
      <div className="mb-4 flex items-center gap-2 print:hidden"><Link href="/advertiser/invoices" className="text-sm underline">← All</Link><span className="flex-1" /><PrintButton label="Download PDF / Print" /></div>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red print:hidden">{sp.error}</p>}
      {sp.reported && <p className="mb-4 rounded bg-emerald-50 p-3 text-sm print:hidden">Thank you. Our finance team will confirm your payment and a receipt will appear here.</p>}
      <div className="grid gap-6 xl:grid-cols-[1fr_20rem]">
        <InvoiceDocument inv={inv} billing={billing} />
        {inv.doc_type !== "quotation" && (
          <aside className="space-y-4 print:hidden">
            <section className="rounded-lg bg-white p-4 text-sm shadow-sm">
              <h2 className="mb-2 font-black uppercase">Payments</h2>
              <ul className="space-y-1">{(pays ?? []).map((p, i) => <li key={i}>{rupees(p.amount_paise)} · {label(PAY_IN_METHODS, p.method)} · {ist(p.received_on)} · <strong>{p.status === "submitted" ? "being verified" : p.status}</strong>{p.receipt_number && ` · Receipt ${p.receipt_number}`}</li>)}</ul>
              {!pays?.length && <p className="text-gray-500">No payments yet.</p>}
            </section>
            {balance > 0 && inv.status !== "cancelled" && inv.status !== "draft" && (
              <form action={reportPayment} className="grid gap-2 rounded-lg border-2 border-ink bg-white p-4 text-sm shadow-sm">
                <h2 className="font-black uppercase">I have paid</h2>
                <p className="text-xs text-gray-600">Pay by UPI or bank transfer using the details on the invoice, then tell us the transaction ID (UTR).</p>
                <input type="hidden" name="invoice_id" value={id} />
                <input name="amount" required inputMode="decimal" defaultValue={balance / 100} aria-label="Amount paid ₹" className={f} />
                <select name="method" className={f}><option value="upi">UPI</option><option value="bank_transfer">Bank transfer</option><option value="cheque">Cheque</option></select>
                <input name="reference" required placeholder="UTR / transaction ID" className={`${f} font-mono`} />
                <input type="date" name="paid_on" defaultValue={todayIST()} className={f} />
                <button className="rounded-full bg-red py-2 font-bold text-white">Send payment details</button>
              </form>)}
          </aside>)}
      </div>
    </>
  );
}
