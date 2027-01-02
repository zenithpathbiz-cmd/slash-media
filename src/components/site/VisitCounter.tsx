"use client";
import { useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

/** Footer "Total Visits": counts one visit per browser session and shows the live total. */
export function VisitCounter({ label, locale }: { label: string; locale: string }) {
  const [total, setTotal] = useState<number | null>(null);
  useEffect(() => {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    let counted = false;
    try {
      counted = !!sessionStorage.getItem("slash_visit");
      if (!counted) sessionStorage.setItem("slash_visit", "1");
    } catch { /* storage blocked: count this page view */ }
    browserClient().rpc(counted ? "site_visit_total" : "record_site_visit").then(({ data }) => {
      if (typeof data === "number" || typeof data === "string") setTotal(Number(data));
    });
  }, []);
  return (
    <p className="text-sm text-white/80" aria-live="polite">
      👁️ {label}: <span className="font-bold text-white tabular-nums">{total === null ? "…" : total.toLocaleString(locale)}</span>
    </p>
  );
}
