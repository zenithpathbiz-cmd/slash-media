"use client";
import { useState } from "react";
import { estimate, rupees, SLOTS, type RateCard } from "@/lib/commerce";

/** Live price estimate from the rate card as the advertiser picks placements and dates. */
export function Estimate({ card }: { card: RateCard | null }) {
  const [slots, setSlots] = useState<string[]>([]);
  const [start, setStart] = useState(""); const [end, setEnd] = useState("");
  const days = start && end ? Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 864e5) + 1) : 0;
  const e = estimate(card, slots, days);
  const f = "mt-1 w-full rounded border-2 px-2 py-2 text-sm";
  return (
    <>
      <label className="text-sm font-semibold">Start date<input type="date" name="start" required value={start} onChange={(x) => setStart(x.target.value)} className={f} /></label>
      <label className="text-sm font-semibold">End date<input type="date" name="end" required min={start} value={end} onChange={(x) => setEnd(x.target.value)} className={f} /></label>
      <div className="text-sm font-semibold sm:col-span-2">Placements
        <div className="mt-1 grid gap-1.5 sm:grid-cols-2">{SLOTS.map(([v, n, size]) => (
          <label key={v} className="flex items-center gap-2 rounded border-2 px-2 py-1.5 font-normal has-checked:border-red has-checked:bg-red/5">
            <input type="checkbox" name="slots" value={v} checked={slots.includes(v)} onChange={(x) => setSlots((s) => x.target.checked ? [...s, v] : s.filter((y) => y !== v))} className="accent-red" />
            {n} <span className="text-xs text-gray-500">{size}{card?.slots?.[v]?.per_day_paise ? ` · ${rupees(card.slots[v].per_day_paise)}/day` : ""}</span>
          </label>))}</div>
      </div>
      <div className="rounded-lg bg-soft p-4 text-sm sm:col-span-2">
        <p className="font-black uppercase">Estimated price</p>
        {days > 0 && slots.length > 0 && !e.onRequest ? (
          <p>{days} days × {slots.length} placement{slots.length > 1 ? "s" : ""}: <strong>{rupees(e.net)}</strong> + GST {rupees(e.gst)} = <strong className="text-lg">{rupees(e.total)}</strong></p>
        ) : <p>{days > 0 && slots.length > 0 ? "Some placements are priced on request. " : "Pick dates and placements. "}Our team confirms the final price in a quotation.</p>}
        <p className="mt-1 text-xs text-gray-500">Estimate only. Targeting, volume and package deals can change the price.</p>
      </div>
    </>
  );
}
