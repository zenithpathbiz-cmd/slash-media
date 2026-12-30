import { DOC_TYPES, label, rupees, stateName } from "@/lib/commerce";

export type Billing = { legal_name?: string; gstin?: string; pan?: string; address?: string; state_code?: string; email?: string; phone?: string;
  bank_name?: string; account_name?: string; account_number?: string; ifsc?: string; upi_id?: string; invoice_terms?: string };
export type InvoiceView = {
  doc_type: string; number: string; issue_date: string; due_date: string | null; valid_until: string | null; status: string;
  place_of_supply: string | null; seller_state: string; subtotal_paise: number; cgst_paise: number; sgst_paise: number; igst_paise: number;
  total_paise: number; paid_paise: number; notes: string | null; terms: string | null;
  account: { name: string; gstin: string | null; billing_address: string | null; state_code: string | null; email: string | null; phone: string | null } | null;
  items: { position: number; description: string; hsn_sac: string; quantity: number; rate_paise: number; gst_rate: number; amount_paise: number }[];
};

const d = (s: string | null) => (s ? new Date(`${s}T00:00:00+05:30`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—");

/** Printable quotation / proforma / tax invoice. Print → "Save as PDF" gives the PDF. */
export function InvoiceDocument({ inv, billing }: { inv: InvoiceView; billing: Billing }) {
  const title = inv.doc_type === "tax_invoice" ? "TAX INVOICE" : label(DOC_TYPES, inv.doc_type).toUpperCase();
  const inter = inv.igst_paise > 0;
  const missing = !billing.legal_name || !billing.gstin;
  return (
    <article className="invoice mx-auto max-w-3xl bg-white p-6 text-sm text-ink shadow print:max-w-none print:p-0 print:shadow-none sm:p-10">
      {missing && inv.doc_type === "tax_invoice" && <p className="mb-4 rounded bg-red/10 p-2 text-xs text-red print:hidden">Company legal name and GSTIN are not filled in (Finance → Billing settings). A tax invoice needs them.</p>}
      {inv.status === "cancelled" && <p className="mb-4 text-center text-2xl font-black text-red">CANCELLED</p>}
      <header className="flex flex-wrap justify-between gap-4 border-b-4 border-red pb-4">
        <div>
          <p className="text-2xl font-black">{billing.legal_name || "SLASH Media Network"}</p>
          <p className="whitespace-pre-line text-xs text-gray-700">{billing.address}</p>
          <p className="text-xs">{billing.gstin && <>GSTIN: <strong>{billing.gstin}</strong> · </>}{billing.pan && <>PAN: {billing.pan} · </>}State: {stateName(billing.state_code ?? inv.seller_state)} ({billing.state_code ?? inv.seller_state})</p>
          <p className="text-xs">{[billing.email, billing.phone].filter(Boolean).join(" · ")}</p>
        </div>
        <div className="text-end">
          <p className="text-xl font-black tracking-wide text-red">{title}</p>
          <p className="font-mono font-bold">{inv.number}</p>
          <p className="text-xs">Date: {d(inv.issue_date)}</p>
          {inv.doc_type === "tax_invoice" && <p className="text-xs">Due: {d(inv.due_date)}</p>}
          {inv.doc_type === "quotation" && <p className="text-xs">Valid until: {d(inv.valid_until)}</p>}
        </div>
      </header>
      <section className="mt-4 grid gap-4 sm:grid-cols-2">
        <div><p className="text-xs font-bold uppercase text-gray-500">Bill to</p>
          <p className="font-bold">{inv.account?.name}</p><p className="whitespace-pre-line text-xs">{inv.account?.billing_address}</p>
          {inv.account?.gstin && <p className="text-xs">GSTIN: <strong>{inv.account.gstin}</strong></p>}
          <p className="text-xs">{[inv.account?.email, inv.account?.phone].filter(Boolean).join(" · ")}</p></div>
        <div className="sm:text-end"><p className="text-xs font-bold uppercase text-gray-500">Place of supply</p><p>{stateName(inv.place_of_supply)} ({inv.place_of_supply ?? "—"})</p></div>
      </section>
      <table className="mt-4 w-full border-collapse text-xs">
        <thead><tr className="bg-ink text-white"><th className="p-2 text-start">#</th><th className="p-2 text-start">Description</th><th className="p-2">HSN/SAC</th><th className="p-2 text-end">Qty</th><th className="p-2 text-end">Rate</th><th className="p-2 text-end">GST %</th><th className="p-2 text-end">Amount</th></tr></thead>
        <tbody>{inv.items.map((it, i) => (
          <tr key={i} className="border-b"><td className="p-2">{i + 1}</td><td className="p-2">{it.description}</td><td className="p-2 text-center font-mono">{it.hsn_sac}</td>
            <td className="p-2 text-end">{Number(it.quantity)}</td><td className="p-2 text-end">{rupees(it.rate_paise)}</td><td className="p-2 text-end">{Number(it.gst_rate)}%</td><td className="p-2 text-end">{rupees(it.amount_paise)}</td></tr>))}
        </tbody>
      </table>
      <div className="mt-3 ms-auto w-full max-w-xs space-y-1 text-sm">
        <p className="flex justify-between"><span>Taxable value</span><span>{rupees(inv.subtotal_paise)}</span></p>
        {inter ? <p className="flex justify-between"><span>IGST</span><span>{rupees(inv.igst_paise)}</span></p> : <>
          <p className="flex justify-between"><span>CGST</span><span>{rupees(inv.cgst_paise)}</span></p>
          <p className="flex justify-between"><span>SGST</span><span>{rupees(inv.sgst_paise)}</span></p></>}
        <p className="flex justify-between border-t-2 border-ink pt-1 text-base font-black"><span>Total</span><span>{rupees(inv.total_paise)}</span></p>
        {inv.paid_paise > 0 && <><p className="flex justify-between text-emerald-700"><span>Paid</span><span>{rupees(inv.paid_paise)}</span></p>
          <p className="flex justify-between font-bold"><span>Balance due</span><span>{rupees(inv.total_paise - inv.paid_paise)}</span></p></>}
      </div>
      {inv.notes && <p className="mt-4 text-xs"><strong>Notes:</strong> {inv.notes}</p>}
      {(billing.account_number || billing.upi_id) && inv.doc_type !== "quotation" && (
        <section className="mt-4 rounded border p-3 text-xs"><p className="font-bold uppercase">Payment details</p>
          {billing.account_number && <p>{billing.bank_name} · A/c name: {billing.account_name} · A/c no: <span className="font-mono">{billing.account_number}</span> · IFSC: <span className="font-mono">{billing.ifsc}</span></p>}
          {billing.upi_id && <p>UPI: <span className="font-mono">{billing.upi_id}</span></p>}
          <p>Please quote <strong>{inv.number}</strong> with your payment.</p></section>)}
      <p className="mt-4 whitespace-pre-line text-xs text-gray-600">{inv.terms || billing.invoice_terms}</p>
      <p className="mt-6 text-[10px] text-gray-400">This is a computer-generated document.</p>
    </article>
  );
}
