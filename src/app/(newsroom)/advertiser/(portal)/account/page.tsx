import { PageTitle } from "@/components/newsroom/Shell";
import { requireAdvertiser } from "@/lib/advertiser";
import { GST_STATES } from "@/lib/commerce";
import { updateMyAccount } from "../../actions";

export default async function AdvAccount({ searchParams }: { searchParams: Promise<{ error?: string; saved?: string }> }) {
  const sp = await searchParams;
  const { account: a } = await requireAdvertiser();
  const f = "mt-1 w-full rounded border-2 px-2 py-2 text-sm";
  return (
    <>
      <PageTitle>Account & billing</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      {sp.saved && <p className="mb-4 rounded bg-emerald-50 p-3 text-sm">Saved.</p>}
      <form action={updateMyAccount} className="grid max-w-2xl gap-3 rounded-lg bg-white p-5 shadow-sm sm:grid-cols-2">
        <label className="text-sm font-semibold sm:col-span-2">Business name<input name="name" required defaultValue={a.name} className={f} /></label>
        <label className="text-sm font-semibold">GSTIN<input name="gstin" maxLength={15} defaultValue={a.gstin ?? ""} className={`${f} font-mono uppercase`} /></label>
        <label className="text-sm font-semibold">State<select name="state_code" defaultValue={a.state_code ?? "10"} className={f}>{GST_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>
        <label className="text-sm font-semibold">Phone<input name="phone" defaultValue={a.phone ?? ""} className={f} /></label>
        <label className="text-sm font-semibold">Website<input name="website" defaultValue={a.website ?? ""} className={f} /></label>
        <label className="text-sm font-semibold sm:col-span-2">Billing address<textarea name="billing_address" rows={2} defaultValue={a.billing_address ?? ""} className={f} /></label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="consent_email" defaultChecked={a.consent_email} className="accent-red" /> Send me offers and audience updates by email</label>
        <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="consent_whatsapp" defaultChecked={a.consent_whatsapp} className="accent-red" /> Send me updates on WhatsApp</label>
        <p className="text-xs text-gray-500 sm:col-span-2">You can unsubscribe at any time by unticking these boxes. Invoices and campaign notices are always sent.</p>
        <button className="rounded-full bg-ink py-2 font-bold text-white sm:col-span-2">Save</button>
      </form>
    </>
  );
}
