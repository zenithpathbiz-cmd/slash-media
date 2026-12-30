"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { runOutsourceNow } from "@/app/(newsroom)/newsroom/(app)/ai/outsource-actions";

export function OutsourceRunButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={pending} onClick={() => start(async () => setMsg((await runOutsourceNow()).message))}
          className="min-h-10 rounded-full bg-ink px-5 text-sm font-bold text-white disabled:opacity-60">
          {pending ? "Starting…" : "Run the desk now"}
        </button>
        {msg && <button type="button" onClick={() => router.refresh()} className="min-h-10 rounded-full border-2 px-4 text-sm font-bold">Refresh results</button>}
      </div>
      {msg && <p role="status" className="mt-2 text-sm text-gray-700">{msg}</p>}
    </div>
  );
}
