"use client";
import { useState } from "react";
import { DocUpload } from "@/components/newsroom/DocUpload";
import { PAYMENT_KINDS } from "@/lib/reporters";
import { createClaim } from "./actions";

export function ClaimForm({ uid, stories, assignments }: { uid: string; stories: { id: string; headline: string }[]; assignments: { id: string; title: string }[] }) {
  const [receipt, setReceipt] = useState("");
  const f = "mt-1 w-full rounded border-2 border-gray-200 px-3 py-2.5 outline-none focus:border-red";
  return (
    <form action={createClaim} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Type
          <select name="kind" className={f}>{PAYMENT_KINDS.filter(([k]) => k !== "bonus").map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        </label>
        <label className="block text-sm font-semibold">Amount (₹)<input name="amount" type="number" inputMode="decimal" min="1" max="200000" step="0.01" required className={f} /></label>
      </div>
      <label className="block text-sm font-semibold">What is it for?<textarea name="description" required minLength={3} maxLength={1000} rows={2} placeholder="e.g. Bus fare Bettiah–Narkatiaganj for flood report" className={f} /></label>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">Story (optional)
          <select name="article_id" className={f}><option value="">—</option>{stories.map((s) => <option key={s.id} value={s.id}>{s.headline.slice(0, 70)}</option>)}</select>
        </label>
        <label className="block text-sm font-semibold">Assignment (optional)
          <select name="assignment_id" className={f}><option value="">—</option>{assignments.map((s) => <option key={s.id} value={s.id}>{s.title.slice(0, 70)}</option>)}</select>
        </label>
      </div>
      <input type="hidden" name="receipt_path" value={receipt} />
      <DocUpload uid={uid} kind="receipt" label="Receipt / bill photo (optional)" done={!!receipt} onUploaded={setReceipt} />
      <button className="min-h-12 w-full rounded-full bg-red font-bold text-white hover:bg-red-dark">Send claim</button>
    </form>
  );
}
