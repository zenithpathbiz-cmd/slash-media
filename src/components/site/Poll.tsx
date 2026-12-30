"use client";
import { useCallback, useEffect, useState } from "react";
import { browserClient } from "@/lib/supabase/browser";

type R = { question: string; options: string[]; counts: number[]; is_open: boolean };

function voterKey() {
  try {
    let k = localStorage.getItem("slash_voter");
    if (!k) { k = crypto.randomUUID().replace(/-/g, ""); localStorage.setItem("slash_voter", k); }
    return k;
  } catch { return crypto.randomUUID().replace(/-/g, ""); }
}

export function Poll({ id }: { id: string }) {
  const [r, setR] = useState<R | null>(null);
  const [voted, setVoted] = useState(false);
  const load = useCallback(async () => {
    const { data } = await browserClient().rpc("poll_results", { p_poll: id });
    setR(((data as R[] | null) ?? [])[0] ?? null);
  }, [id]);
  useEffect(() => {
    const t = setTimeout(() => { load(); try { setVoted(localStorage.getItem(`slash_poll_${id}`) === "1"); } catch {} }, 0);
    return () => clearTimeout(t);
  }, [id, load]);
  if (!r) return null;
  const total = r.counts.reduce((a, b) => a + b, 0);
  const showResults = voted || !r.is_open;
  return (
    <div className="not-prose my-8 rounded border-2 border-ink p-4">
      <p className="text-xs font-black uppercase text-red">/ Poll</p>
      <p className="mt-1 text-lg font-bold">{r.question}</p>
      <ul className="mt-3 space-y-2">
        {r.options.map((o, i) => {
          const pct = total ? Math.round((r.counts[i] / total) * 100) : 0;
          return (
            <li key={i}>
              {showResults ? (
                <div className="relative overflow-hidden rounded bg-soft px-3 py-2 text-sm"><div className="absolute inset-y-0 start-0 bg-red/20" style={{ width: `${pct}%` }} /><span className="relative flex justify-between font-semibold"><span>{o}</span><span>{pct}%</span></span></div>
              ) : (
                <button type="button" onClick={async () => {
                  await browserClient().rpc("vote_poll", { p_poll: id, p_option: i, p_voter: voterKey() });
                  try { localStorage.setItem(`slash_poll_${id}`, "1"); } catch {}
                  setVoted(true); load();
                }} className="w-full rounded border-2 border-ink px-3 py-2 text-start text-sm font-semibold hover:border-red hover:text-red">{o}</button>
              )}
            </li>
          );
        })}
      </ul>
      {showResults && <p className="mt-2 text-xs text-muted">{total} votes{!r.is_open && " · closed"}</p>}
    </div>
  );
}
