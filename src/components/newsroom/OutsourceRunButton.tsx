"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import type { OutsourceSummary } from "@/lib/ai/outsource";
import { runOutsourceNow } from "@/app/(newsroom)/newsroom/(app)/ai/outsource-actions";

const tone = { published: "bg-red text-white", review: "bg-amber-100 text-amber-800", rejected: "bg-gray-200 text-gray-700", failed: "bg-orange-100 text-orange-800" };

export function OutsourceRunButton() {
  const [pending, start] = useTransition();
  const [r, setR] = useState<OutsourceSummary | null>(null);
  return (
    <div>
      <button type="button" disabled={pending} onClick={() => start(async () => setR(await runOutsourceNow()))}
        className="min-h-10 rounded-full bg-ink px-5 text-sm font-bold text-white disabled:opacity-60">
        {pending ? "Desk is working… (1–4 min)" : "Run the desk now"}
      </button>
      {r && (
        <div className="mt-3 rounded bg-gray-50 p-3 text-sm" role="status">
          <p className="font-bold">{r.ok ? "Run finished" : "Run stopped"}{r.message ? ` — ${r.message}` : ""}</p>
          <p className="text-xs text-gray-500">{r.newItems} new feed items · {r.tokens.toLocaleString("en-IN")} tokens · {r.seconds}s</p>
          <ul className="mt-2 space-y-1">
            {r.stories.map((s, i) => (
              <li key={i}>
                <span className={`me-2 rounded px-1.5 text-xs font-bold ${tone[s.status]}`}>{s.status}</span>
                {s.articleId ? <Link className="font-semibold underline" href={`/newsroom/articles/${s.articleId}`}>{s.title}</Link> : s.title}
                {s.editions && <span className="text-xs text-gray-500"> · {s.editions.join(", ")}</span>}
                <span className="block text-xs text-gray-500">{s.reason}</span>
              </li>
            ))}
          </ul>
          {r.feeds.some((f) => f.items === 0) && <p className="mt-2 text-xs text-gray-500">Feeds with no items this run: {r.feeds.filter((f) => f.items === 0).length} (check the feed list).</p>}
        </div>
      )}
    </div>
  );
}
