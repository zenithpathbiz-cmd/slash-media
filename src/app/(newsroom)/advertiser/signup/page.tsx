import Image from "next/image";
import { redirect } from "next/navigation";
import { requireSignedIn } from "@/lib/auth";
import { GST_STATES } from "@/lib/commerce";
import { signupAdvertiser } from "../actions";

export const dynamic = "force-dynamic";

export default async function AdvertiserSignup({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { db, uid, profile } = await requireSignedIn();
  const { data } = await db.from("account_users").select("account_id").eq("user_id", uid).limit(1).maybeSingle();
  if (data) redirect("/advertiser");
  const f = "mt-1 w-full rounded border-2 border-gray-200 px-3 py-2.5 outline-none focus:border-red";
  return (
    <main className="mx-auto max-w-lg p-4">
      <div className="rounded-lg border-t-8 border-red bg-white p-6 shadow-xl">
        <Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="h-10 w-auto" />
        <h1 className="slash-title mt-4 text-2xl">Your business details</h1>
        <p className="mt-1 text-sm text-gray-600">Used on quotations and GST invoices. You can change them later.</p>
        {sp.error && <p role="alert" className="mt-3 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
        <form action={signupAdvertiser} className="mt-4 space-y-3">
          <label className="block text-sm font-semibold">Business / brand name<input name="company" required minLength={2} className={f} /></label>
          <label className="block text-sm font-semibold">Your name<input name="contact" required defaultValue={profile?.full_name ?? ""} className={f} /></label>
          <label className="block text-sm font-semibold">Mobile / WhatsApp<input name="phone" required type="tel" className={f} /></label>
          <label className="block text-sm font-semibold">State<select name="state_code" defaultValue="10" className={f}>{GST_STATES.map(([c, n]) => <option key={c} value={c}>{n}</option>)}</select></label>
          <label className="block text-sm font-semibold">Billing address<textarea name="address" rows={2} className={f} /></label>
          <label className="block text-sm font-semibold">GSTIN <span className="font-normal text-gray-500">(optional)</span><input name="gstin" maxLength={15} className={`${f} font-mono uppercase`} /></label>
          <label className="block text-sm font-semibold">Website <span className="font-normal text-gray-500">(optional)</span><input name="website" type="url" placeholder="https://" className={f} /></label>
          <button className="min-h-12 w-full rounded-full bg-red font-bold text-white">Continue to dashboard</button>
        </form>
      </div>
    </main>
  );
}
