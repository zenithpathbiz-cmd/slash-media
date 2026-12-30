"use client";
import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import type { Dict } from "@/lib/i18n";

type District = { id: string; name: string };

export function TipForm({ d, lang, districts }: { d: Dict; lang: string; districts: District[] }) {
  const [ref, setRef] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [lookup, setLookup] = useState<string | null>(null);

  async function submit(form: FormData) {
    setBusy(true); setError(null);
    const { data, error } = await browserClient().rpc("submit_tip", {
      p_type: String(form.get("tip_type") ?? "news"),
      p_title: String(form.get("title") ?? ""), p_details: String(form.get("details") ?? ""),
      p_name: String(form.get("name") ?? ""), p_contact: String(form.get("contact") ?? ""),
      p_is_confidential: form.get("confidential") === "on", p_language: lang,
      p_district: (form.get("district") as string) || null, p_location: String(form.get("location") ?? ""),
    });
    setBusy(false);
    if (error) setError(error.message.includes("check") ? "Please write a headline (5+ characters) and details (20+ characters)." : error.message);
    else setRef(data as string);
  }
  async function track(form: FormData) {
    const { data } = await browserClient().rpc("get_tip_status", { p_reference: String(form.get("ref") ?? "") });
    const row = (data as { status: string }[] | null)?.[0];
    setLookup(row ? row.status : "—");
  }

  const field = "mt-1 w-full rounded border-2 border-line px-3 py-2.5 outline-none focus:border-red";
  if (ref) return (
    <div className="rounded border-2 border-ink bg-soft p-6 text-center">
      <p>{d.tipThanks}</p><p className="mt-2 font-mono text-3xl font-black text-red" dir="ltr">{ref}</p>
    </div>
  );
  return (
    <div className="space-y-10">
      <form action={submit} className="space-y-4">
        <label className="block font-semibold">{d.tipType}
          <select name="tip_type" className={field} defaultValue="news">
            {(["news", "civic_issue", "investigation", "correction", "other"] as const).map((k) => <option key={k} value={k}>{d[`tipType_${k}`]}</option>)}
          </select>
        </label>
        <label className="block font-semibold">{d.tipHeadline}<input name="title" required minLength={5} maxLength={200} className={field} /></label>
        <label className="block font-semibold">{d.tipDetails}<textarea name="details" required minLength={20} maxLength={8000} rows={6} className={field} /></label>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block font-semibold">{d.tipDistrict}
            <select name="district" className={field} defaultValue=""><option value="">—</option>{districts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select>
          </label>
          <label className="block font-semibold">{d.tipLocation}<input name="location" maxLength={200} className={field} /></label>
          <label className="block font-semibold">{d.tipName}<input name="name" maxLength={120} className={field} /></label>
          <label className="block font-semibold">{d.tipContact}<input name="contact" maxLength={160} className={field} /></label>
        </div>
        <label className="flex items-center gap-2"><input type="checkbox" name="confidential" className="size-5 accent-red" /> {d.tipConfidential}</label>
        {error && <p role="alert" className="text-red">{error}</p>}
        <button disabled={busy} className="min-h-12 rounded-full bg-red px-8 font-bold text-white hover:bg-red-dark disabled:opacity-50">{busy ? "…" : d.send}</button>
      </form>
      <form action={track} className="rounded border border-line p-4">
        <p className="font-bold">{d.trackTip}</p>
        <div className="mt-2 flex gap-2">
          <input name="ref" placeholder="SL-XXXXXXXX" aria-label={d.reference} dir="ltr" className="flex-1 rounded border-2 border-line px-3 py-2 font-mono uppercase" />
          <button className="rounded-full border-2 border-ink px-5 font-bold">{d.check}</button>
        </div>
        {lookup && <p className="mt-2">{d.status}: <strong>{lookup}</strong></p>}
      </form>
    </div>
  );
}
