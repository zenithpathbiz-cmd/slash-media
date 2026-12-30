import { PageTitle } from "@/components/newsroom/Shell";
import { requireAdvertiser } from "@/lib/advertiser";
import type { RateCard } from "@/lib/commerce";
import { LANGUAGE_NAMES } from "@/lib/reporters";
import { createCampaign } from "../../../actions";
import { Estimate } from "./Estimate";

export default async function NewCampaign({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const { db } = await requireAdvertiser();
  const [{ data: districts }, { data: cats }, { data: card }] = await Promise.all([
    db.from("geographic_locations").select("id,names").eq("level", "district").order("slug"),
    db.from("categories").select("id,slug,names").eq("is_active", true).order("sort_order"),
    db.from("site_settings").select("value").eq("key", "ad_rate_card").maybeSingle(),
  ]);
  const f = "mt-1 w-full rounded border-2 px-2 py-2 text-sm";
  const chips = (name: string, opts: [string, string][]) => <div className="mt-1 flex max-h-44 flex-wrap gap-1.5 overflow-y-auto">{opts.map(([v, l]) => (
    <label key={v} className="flex items-center gap-1 rounded-full border-2 px-2.5 py-1 text-xs font-normal has-checked:border-red has-checked:bg-red/5"><input type="checkbox" name={name} value={v} className="accent-red" />{l}</label>))}</div>;
  return (
    <>
      <PageTitle>New campaign</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      <form action={createCampaign} className="grid gap-4 rounded-lg bg-white p-5 shadow-sm sm:grid-cols-2">
        <label className="text-sm font-semibold sm:col-span-2">Campaign name<input name="name" required minLength={3} placeholder="e.g. Holi sale — Bettiah showroom" className={f} /></label>
        <Estimate card={(card?.value ?? null) as RateCard | null} />
        <div className="text-sm font-semibold sm:col-span-2">Language editions <span className="font-normal text-gray-500">(none selected = all)</span>{chips("languages", Object.entries(LANGUAGE_NAMES))}</div>
        <div className="text-sm font-semibold sm:col-span-2">Districts <span className="font-normal text-gray-500">(none = everywhere)</span>{chips("location_ids", (districts ?? []).map((d) => [d.id, (d.names as Record<string, string>).hi]))}</div>
        <div className="text-sm font-semibold sm:col-span-2">News categories <span className="font-normal text-gray-500">(none = all)</span>{chips("category_ids", (cats ?? []).map((c) => [c.id, (c.names as Record<string, string>).hi ?? c.slug]))}</div>
        <div className="text-sm font-semibold">Devices <span className="font-normal text-gray-500">(none = all)</span>{chips("devices", [["mobile", "Mobile"], ["desktop", "Desktop / laptop"]])}</div>
        <label className="text-sm font-semibold">Budget (₹, optional)<input name="budget" inputMode="decimal" className={f} /></label>
        <label className="text-sm font-semibold sm:col-span-2">Anything else we should know?<textarea name="notes" rows={2} className={f} /></label>
        <p className="text-xs text-gray-500 sm:col-span-2">Next you will upload your ad images or video. SLASH reviews every ad before it goes live and labels it “Advertisement”. Political, misleading, adult, betting or illegal ads are not accepted.</p>
        <button className="min-h-12 rounded-full bg-red font-bold text-white sm:col-span-2">Save and add creatives</button>
      </form>
    </>
  );
}
