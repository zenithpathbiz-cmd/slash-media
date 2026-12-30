import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { GST_STATES } from "@/lib/commerce";
import type { Billing } from "@/components/InvoiceDocument";
import { saveBilling } from "../actions";

export default async function BillingSettings({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const sp = await searchParams;
  const { db } = await requireNewsroom("finance.manage");
  const { data } = await db.from("site_settings").select("value").eq("key", "billing").maybeSingle();
  const b = (data?.value ?? {}) as Billing;
  const f = "mt-1 w-full rounded border-2 px-2 py-2 text-sm";
  const field = (k: keyof Billing, l: string, extra = "") => <label className={`text-sm font-semibold ${extra}`}>{l}<input name={k} defaultValue={b[k] ?? ""} className={f} /></label>;
  return (
    <>
      <PageTitle>Billing settings</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      {sp.saved && <p className="mb-4 rounded bg-emerald-50 p-3 text-sm">Saved. New and existing documents show these details.</p>}
      <form action={saveBilling} className="grid max-w-3xl gap-3 rounded-lg bg-white p-5 shadow-sm sm:grid-cols-2">
        <p className="text-sm text-gray-600 sm:col-span-2">These appear on every quotation and invoice. Fill them exactly as on your GST registration.</p>
        {field("legal_name", "Legal name of the business", "sm:col-span-2")}
        {field("gstin", "GSTIN")}{field("pan", "PAN")}
        <label className="text-sm font-semibold sm:col-span-2">Registered address<textarea name="address" rows={2} defaultValue={b.address ?? ""} className={f} /></label>
        <label className="text-sm font-semibold">State<select name="state_code" defaultValue={b.state_code ?? "10"} className={f}>{GST_STATES.map(([c, n]) => <option key={c} value={c}>{c} · {n}</option>)}</select></label>
        {field("email", "Billing email")}{field("phone", "Billing phone")}
        <h2 className="mt-2 font-black uppercase sm:col-span-2">Bank & UPI (shown on invoices)</h2>
        {field("bank_name", "Bank name")}{field("account_name", "Account holder name")}{field("account_number", "Account number")}{field("ifsc", "IFSC")}{field("upi_id", "UPI ID")}
        <label className="text-sm font-semibold sm:col-span-2">Default terms<textarea name="invoice_terms" rows={3} defaultValue={b.invoice_terms ?? ""} className={f} /></label>
        <button className="rounded-full bg-ink px-6 py-2 font-bold text-white sm:col-span-2">Save billing details</button>
      </form>
    </>
  );
}
