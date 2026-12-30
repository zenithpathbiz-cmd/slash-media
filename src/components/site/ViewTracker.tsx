"use client";
import { useEffect } from "react";
import { browserClient } from "@/lib/supabase/browser";

/** Counts one view per article per browser session. */
export function ViewTracker({ id }: { id: string }) {
  useEffect(() => {
    const key = `slash_v_${id}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
    } catch { /* storage blocked: still count */ }
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return;
    browserClient().rpc("record_view", { p_article: id }).then(() => {});
  }, [id]);
  return null;
}
