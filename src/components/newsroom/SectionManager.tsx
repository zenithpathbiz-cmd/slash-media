"use client";
import { useState, useTransition } from "react";
import { deleteSection, reorderSections, saveSection } from "@/app/(newsroom)/newsroom/(app)/homepage/actions";
import { ARTICLE_TYPES } from "@/lib/roles";

type Row = { id: string; section_type: string; title: Record<string, string>; filter_value: string | null; layout: string; item_limit: number; is_active: boolean; position: number };
type Opt = { value: string; label: string };

const TYPE_LABELS: Record<string, string> = {
  lead: "Lead stories", latest: "Latest news", category: "Category", story_type: "Story type", tag: "Tag", location: "District",
  vertical: "SLASH vertical", most_read: "Most read (7 days)", editors_picks: "Editor's picks", trending_topics: "Trending topics",
  districts: "District links", tip_promo: "Send-a-tip banner", newsletter: "Newsletter sign-up",
};
const NEEDS_FILTER = ["category", "story_type", "tag", "location", "vertical"];
const NO_STORIES = ["trending_topics", "districts", "tip_promo", "newsletter"];

function SectionForm({ row, lang, options, position, onDone }: { row?: Row; lang: string; options: Record<string, Opt[]>; position?: number; onDone?: () => void }) {
  const [type, setType] = useState(row?.section_type ?? "category");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const f = "rounded border-2 border-gray-200 px-2 py-1.5 text-sm";
  const filterOpts: Opt[] | null = type === "story_type" ? ARTICLE_TYPES.map(([v, l]) => ({ value: v, label: l })) : options[type] ?? null;
  return (
    <form className="grid gap-2 text-sm md:grid-cols-6" action={(fd) => start(async () => { const r = await saveSection(fd); setError(r.error ?? null); if (!r.error) onDone?.(); })}>
      {row && <input type="hidden" name="id" value={row.id} />}
      <input type="hidden" name="language_code" value={lang} />
      <input type="hidden" name="position" value={position ?? 999} />
      <label className="md:col-span-2">Type
        <select name="section_type" value={type} onChange={(e) => setType(e.target.value)} disabled={!!row} className={`${f} w-full`}>
          {Object.entries(TYPE_LABELS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </select>
        {row && <input type="hidden" name="section_type" value={type} />}
      </label>
      {NEEDS_FILTER.includes(type) && (
        <label className="md:col-span-2">Which
          {filterOpts ? (
            <select name="filter_value" defaultValue={row?.filter_value ?? ""} required className={`${f} w-full`}><option value="">Choose…</option>{filterOpts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          ) : <input name="filter_value" defaultValue={row?.filter_value ?? ""} required placeholder="tag, e.g. बाढ़" className={`${f} w-full`} />}
        </label>
      )}
      {!NO_STORIES.includes(type) && (
        <>
          <label>Layout<select name="layout" defaultValue={row?.layout ?? "grid"} className={`${f} w-full`}><option value="grid">Grid</option><option value="list">List</option><option value="strip">Scroll strip</option><option value="feature">Big + side</option></select></label>
          <label>Stories<input name="item_limit" type="number" min={1} max={24} defaultValue={row?.item_limit ?? 4} className={`${f} w-full`} /></label>
        </>
      )}
      {NO_STORIES.includes(type) && <><input type="hidden" name="layout" value="grid" /><label>Items<input name="item_limit" type="number" min={1} max={24} defaultValue={row?.item_limit ?? 10} className={`${f} w-full`} /></label></>}
      <label className="md:col-span-2">Title (हिंदी)<input name="title_hi" defaultValue={row?.title.hi ?? ""} placeholder="Optional" className={`${f} w-full`} /></label>
      <label className="md:col-span-2">Title (English)<input name="title_en" defaultValue={row?.title.en ?? ""} placeholder="Optional" className={`${f} w-full`} /></label>
      <label className="md:col-span-2">Title (اردو)<input name="title_ur" defaultValue={row?.title.ur ?? ""} dir="rtl" placeholder="Optional" className={`${f} w-full`} /></label>
      <label className="flex items-center gap-2"><input type="checkbox" name="is_active" defaultChecked={row?.is_active ?? true} /> Show</label>
      <div className="flex items-center gap-2 md:col-span-5">
        <button disabled={pending} className="rounded-full bg-ink px-4 py-1.5 font-bold text-white hover:bg-red disabled:opacity-50">{row ? "Save" : "Add section"}</button>
        {error && <span role="alert" className="text-red">{error}</span>}
      </div>
    </form>
  );
}

export function SectionManager({ sections, lang, options }: { sections: Row[]; lang: string; options: Record<string, Opt[]> }) {
  const [rows, setRows] = useState(sections);
  const [open, setOpen] = useState<string | null>(null);
  const [drag, setDrag] = useState<number | null>(null);
  const [, start] = useTransition();

  function move(from: number, to: number) {
    if (to < 0 || to >= rows.length || from === to) return;
    const next = [...rows]; const [r] = next.splice(from, 1); next.splice(to, 0, r);
    setRows(next);
    start(() => reorderSections(next.map((x) => x.id)));
  }
  const label = (r: Row) => [TYPE_LABELS[r.section_type], r.filter_value, r.title.hi || r.title.en].filter(Boolean).join(" · ");

  return (
    <div className="space-y-2">
      {rows.map((r, i) => (
        <div key={r.id} draggable onDragStart={() => setDrag(i)} onDragOver={(e) => e.preventDefault()} onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); }}
          className={`rounded-lg bg-white shadow-sm ${drag === i ? "opacity-50" : ""} ${r.is_active ? "" : "opacity-60"}`}>
          <div className="flex items-center gap-3 p-3">
            <span className="cursor-grab select-none text-xl text-gray-400" aria-hidden>⋮⋮</span>
            <span className="w-6 text-center font-black text-red">{i + 1}</span>
            <button type="button" onClick={() => setOpen(open === r.id ? null : r.id)} className="flex-1 text-start font-semibold hover:text-red">
              {label(r)} <span className="text-xs font-normal text-gray-500">· {r.layout} · {r.item_limit}{r.is_active ? "" : " · hidden"}</span>
            </button>
            <button type="button" aria-label="Move up" onClick={() => move(i, i - 1)} className="rounded px-2 py-1 hover:bg-soft">↑</button>
            <button type="button" aria-label="Move down" onClick={() => move(i, i + 1)} className="rounded px-2 py-1 hover:bg-soft">↓</button>
            <button type="button" aria-label="Delete section" onClick={() => { if (confirm("Delete this section?")) { setRows(rows.filter((x) => x.id !== r.id)); start(() => deleteSection(r.id)); } }} className="rounded px-2 py-1 text-red hover:bg-red/10">✕</button>
          </div>
          {open === r.id && <div className="border-t p-3"><SectionForm row={r} lang={lang} options={options} onDone={() => setOpen(null)} /></div>}
        </div>
      ))}
      <details className="rounded-lg border-2 border-dashed border-gray-300 bg-white p-3">
        <summary className="cursor-pointer font-bold">+ Add a section</summary>
        <div className="mt-3"><SectionForm lang={lang} options={options} position={(rows.length + 1) * 10} onDone={() => location.reload()} /></div>
      </details>
    </div>
  );
}
