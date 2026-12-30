"use client";
import { useActionState } from "react";
import { saveApplication, type ApplyState } from "@/app/(newsroom)/newsroom/apply/actions";
import { AGREEMENT, FIELD_ROLES, ID_TYPES, LANGUAGE_NAMES } from "@/lib/reporters";

type App = {
  full_name: string | null; phone: string | null; address: string | null; district_id: string | null; coverage_ids: string[];
  languages: string[]; requested_role: string; experience: string | null; portfolio_urls: string[]; id_type: string | null;
  id_last4: string | null; is_adult: boolean; agreement_accepted_at: string | null;
} | null;

export function ApplyForm({ app, districts, locked, defaultName }: { app: App; districts: { id: string; name: string }[]; locked: boolean; defaultName: string }) {
  const [state, action, pending] = useActionState<ApplyState, FormData>(saveApplication, {});
  const f = "mt-1 w-full rounded border-2 border-gray-200 px-3 py-2.5 outline-none focus:border-red disabled:bg-gray-50";
  return (
    <form action={action} className="space-y-6">
      <fieldset disabled={locked} className="space-y-4">
        <legend className="mb-2 font-black uppercase">1 · About you</legend>
        <label className="block text-sm font-semibold">Full name (as on your ID)<input name="full_name" required maxLength={120} defaultValue={app?.full_name ?? defaultName} className={f} /></label>
        <label className="block text-sm font-semibold">Mobile number<input name="phone" type="tel" inputMode="tel" maxLength={20} placeholder="+91 98765 43210" defaultValue={app?.phone ?? ""} className={f} /></label>
        <label className="block text-sm font-semibold">Postal address<textarea name="address" rows={2} maxLength={500} defaultValue={app?.address ?? ""} className={f} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_adult" defaultChecked={app?.is_adult} className="size-5 accent-red" /> I am 18 years or older</label>
      </fieldset>

      <fieldset disabled={locked} className="space-y-4">
        <legend className="mb-2 font-black uppercase">2 · Where and how you report</legend>
        <label className="block text-sm font-semibold">Home district
          <select name="district_id" defaultValue={app?.district_id ?? ""} className={f}><option value="">Choose…</option>{districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        </label>
        <label className="block text-sm font-semibold">Other districts you can cover <span className="font-normal text-gray-500">(optional, hold Ctrl / long-press to pick several)</span>
          <select name="coverage_ids" multiple defaultValue={app?.coverage_ids ?? []} className={`${f} h-32`}>{districts.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>
        </label>
        <div className="text-sm font-semibold">Languages you write in
          <div className="mt-2 flex flex-wrap gap-2">{Object.entries(LANGUAGE_NAMES).map(([code, name]) => (
            <label key={code} className="flex items-center gap-1.5 rounded-full border-2 border-gray-200 px-3 py-1.5 font-normal has-checked:border-red has-checked:bg-red/5">
              <input type="checkbox" name="languages" value={code} defaultChecked={app?.languages.includes(code)} className="accent-red" />{name}
            </label>))}
          </div>
        </div>
        <label className="block text-sm font-semibold">I want to join as
          <select name="requested_role" defaultValue={app?.requested_role ?? "reporter"} className={f}>{FIELD_ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label className="block text-sm font-semibold">Experience <span className="font-normal text-gray-500">(past work, publications, beats you know)</span>
          <textarea name="experience" rows={4} maxLength={4000} defaultValue={app?.experience ?? ""} className={f} />
        </label>
        <label className="block text-sm font-semibold">Links to your work <span className="font-normal text-gray-500">(one per line, optional)</span>
          <textarea name="portfolio_urls" rows={2} defaultValue={(app?.portfolio_urls ?? []).join("\n")} className={f} />
        </label>
      </fieldset>

      <fieldset disabled={locked} className="space-y-4">
        <legend className="mb-2 font-black uppercase">3 · Identity</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">ID type
            <select name="id_type" defaultValue={app?.id_type ?? ""} className={f}><option value="">Choose…</option>{ID_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <label className="block text-sm font-semibold">Last 4 characters of ID number<input name="id_last4" maxLength={4} minLength={4} defaultValue={app?.id_last4 ?? ""} dir="ltr" className={`${f} font-mono uppercase`} /></label>
        </div>
        <p className="text-xs text-gray-500">We store only the last 4 characters. Upload the document itself above — it stays private and is seen only by our verification desk.</p>
      </fieldset>

      <fieldset disabled={locked} className="space-y-3 rounded border-2 border-ink p-4">
        <legend className="px-1 font-black uppercase">4 · Reporter agreement</legend>
        <ol className="list-decimal space-y-1.5 ps-5 text-sm">{AGREEMENT.map((a) => <li key={a}>{a}</li>)}</ol>
        <label className="flex items-center gap-2 font-semibold"><input type="checkbox" name="agreement" defaultChecked={!!app?.agreement_accepted_at} className="size-5 accent-red" /> I have read and accept the SLASH reporter agreement</label>
      </fieldset>

      {state.error && <p role="alert" className="rounded bg-red/10 p-3 text-sm text-red">{state.error}</p>}
      {state.ok && <p role="status" className="rounded bg-emerald-50 p-3 text-sm text-emerald-800">{state.ok}</p>}
      {!locked && (
        <div className="flex flex-wrap gap-3">
          <button name="intent" value="draft" disabled={pending} className="min-h-12 rounded-full border-2 border-ink px-6 font-bold disabled:opacity-50">Save draft</button>
          <button name="intent" value="submit" disabled={pending} className="min-h-12 flex-1 rounded-full bg-red px-6 font-bold text-white hover:bg-red-dark disabled:opacity-50">{pending ? "Sending…" : "Submit for verification"}</button>
        </div>
      )}
    </form>
  );
}
