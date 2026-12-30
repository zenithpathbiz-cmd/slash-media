"use client";
import Link from "next/link";
import { useEffect, useState } from "react";

type Saved = { path: string; headline: string; at: number };
const KEY = "slash_saved";
const read = (): Saved[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? "[]"); } catch { return []; } };
const write = (v: Saved[]) => { try { localStorage.setItem(KEY, JSON.stringify(v.slice(0, 200))); } catch {} };

/** Save a story on this device (works without an account; offline reading uses the browser cache). */
export function SaveButton({ path, headline, label, savedLabel }: { path: string; headline: string; label: string; savedLabel: string }) {
  const [saved, setSaved] = useState(false);
  useEffect(() => { const id = requestAnimationFrame(() => setSaved(read().some((s) => s.path === path))); return () => cancelAnimationFrame(id); }, [path]);
  return (
    <button type="button" aria-pressed={saved} onClick={() => {
      const list = read();
      const next = saved ? list.filter((s) => s.path !== path) : [{ path, headline, at: Date.now() }, ...list];
      write(next); setSaved(!saved);
    }} className={`min-h-10 rounded-full border-2 px-3 text-sm font-bold ${saved ? "border-red bg-red text-white" : "border-ink hover:border-red hover:text-red"}`}>
      {saved ? `★ ${savedLabel}` : `☆ ${label}`}
    </button>
  );
}

export function SavedList({ empty }: { empty: string }) {
  const [items, setItems] = useState<Saved[] | null>(null);
  useEffect(() => { const id = requestAnimationFrame(() => setItems(read())); return () => cancelAnimationFrame(id); }, []);
  if (items === null) return null;
  if (!items.length) return <p className="rounded border border-dashed border-line bg-soft p-8 text-center text-muted">{empty}</p>;
  return (
    <ul className="divide-y divide-line">
      {items.map((s) => (
        <li key={s.path} className="flex items-center justify-between gap-3 py-3">
          <Link href={s.path} className="font-semibold hover:text-red">{s.headline}</Link>
          <button type="button" aria-label="Remove" onClick={() => { const next = items.filter((x) => x.path !== s.path); write(next); setItems(next); }} className="text-muted hover:text-red">✕</button>
        </li>
      ))}
    </ul>
  );
}
