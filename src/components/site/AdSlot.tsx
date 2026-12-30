"use client";
import { useEffect, useRef, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

type Ad = { creative_id: string; slot: string; image_url: string | null; video_url: string | null; headline: string | null; body: string | null; alt: string | null; frequency_cap: number };
const LABEL: Record<string, string> = { hi: "विज्ञापन", bho: "विज्ञापन", mai: "विज्ञापन", mag: "विज्ञापन", anp: "विज्ञापन", bajjika: "विज्ञापन", ur: "اشتہار", en: "Advertisement" };

/** Shows one approved ad for this slot/edition/district/category (or nothing). Counts a view once it is half visible. */
export function AdSlot({ slot, lang, locationId, categoryId, className = "" }: { slot: string; lang: string; locationId?: string | null; categoryId?: string | null; className?: string }) {
  const [ad, setAd] = useState<Ad | null>(null);
  const [closed, setClosed] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    const device = window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop";
    browserClient().rpc("serve_ads", { p_slot: slot, p_lang: lang, p_location: locationId ?? null, p_category: categoryId ?? null, p_device: device, p_limit: 3 })
      .then(({ data }) => {
        if (!alive) return;
        const today = new Date().toISOString().slice(0, 10);
        const pick = ((data ?? []) as Ad[]).find((a) => {
          if (!a.frequency_cap) return true;
          try { const v = JSON.parse(localStorage.getItem(`slash-ad-${a.creative_id}`) ?? "{}"); return v.d !== today || (v.n ?? 0) < a.frequency_cap; } catch { return true; }
        });
        setAd(pick ?? null);
      });
    return () => { alive = false; };
  }, [slot, lang, locationId, categoryId]);

  useEffect(() => {
    if (!ad || !ref.current) return;
    const el = ref.current;
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      io.disconnect();
      void browserClient().rpc("record_ad_impressions", { p_creatives: [ad.creative_id] });
      try {
        const today = new Date().toISOString().slice(0, 10);
        const k = `slash-ad-${ad.creative_id}`; const v = JSON.parse(localStorage.getItem(k) ?? "{}");
        localStorage.setItem(k, JSON.stringify({ d: today, n: v.d === today ? (v.n ?? 0) + 1 : 1 }));
      } catch { /* private mode */ }
    }, { threshold: 0.5 });
    io.observe(el);
    return () => io.disconnect();
  }, [ad]);

  if (!ad || closed) return null;
  const href = `/go/ad/${ad.creative_id}`;
  const label = LABEL[lang] ?? "Advertisement";
  if (slot === "mobile_sticky") return (
    <div ref={ref} className="fixed inset-x-0 bottom-14 z-40 flex items-center justify-center bg-white/95 p-1 shadow-[0_-2px_8px_rgba(0,0,0,.15)] md:hidden">
      <span className="absolute start-1 top-0 text-[9px] uppercase text-muted">{label}</span>
      <a href={href} target="_blank" rel="sponsored noopener" className="block">{ad.image_url ? <img src={ad.image_url} alt={ad.alt ?? label} className="h-[50px] w-auto" /> /* eslint-disable-line @next/next/no-img-element */ : <span className="font-bold">{ad.headline}</span>}</a>
      <button type="button" aria-label="Close ad" onClick={() => setClosed(true)} className="absolute end-1 top-0 px-2 text-lg leading-none text-muted">×</button>
    </div>
  );
  return (
    <aside ref={ref} aria-label={label} className={`not-prose my-6 text-center ${className}`}>
      <p className="mb-1 text-[10px] uppercase tracking-widest text-muted">{label}</p>
      <a href={href} target="_blank" rel="sponsored noopener" className="inline-block max-w-full">
        {ad.video_url ? <video src={ad.video_url} autoPlay muted loop playsInline className="mx-auto max-h-[400px] w-full max-w-3xl rounded" />
          : ad.image_url ? <img src={ad.image_url} alt={ad.alt ?? ad.headline ?? label} loading="lazy" className="mx-auto h-auto max-h-[400px] max-w-full rounded" /> /* eslint-disable-line @next/next/no-img-element */ : null}
        {(slot === "native" || !ad.image_url) && ad.headline && (
          <span className="mt-2 block text-start"><span className="block font-bold">{ad.headline}</span>{ad.body && <span className="block text-sm text-muted">{ad.body}</span>}</span>)}
      </a>
    </aside>
  );
}
