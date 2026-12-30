import type { Metadata } from "next";
import Link from "next/link";
import { articlePath, getCategories, getDistricts, searchFiltered, trendingTopics } from "@/lib/data";
import { formatDate, localName, t } from "@/lib/i18n";

export const metadata: Metadata = { title: "Search", robots: { index: false } };
type SP = { q?: string; all?: string; cat?: string; dist?: string; from?: string; to?: string };

export default async function SearchPage({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<SP> }) {
  const { lang } = await params;
  const sp = await searchParams;
  const q = (sp.q ?? "").slice(0, 200);
  const d = t(lang);
  const [cats, districts, topics] = await Promise.all([getCategories(), getDistricts(), trendingTopics(lang, 8)]);
  const active = !!(q || sp.cat || sp.dist || sp.from || sp.to);
  const date = (v?: string) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);
  const results = active ? await searchFiltered({ q, lang: sp.all ? null : lang, categoryId: sp.cat, locationId: sp.dist, from: date(sp.from), to: date(sp.to) }) : [];
  const f = "rounded border-2 border-line bg-paper px-3 py-2 text-sm";
  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="slash-title mb-6 text-3xl">{d.search}</h1>
      <form role="search" className="space-y-3">
        <div className="flex gap-2">
          <input name="q" type="search" defaultValue={q} autoFocus={!active} placeholder={d.searchPlaceholder} aria-label={d.search} className="flex-1 rounded-full border-2 border-ink px-5 py-3 outline-none focus:border-red" />
          <button className="rounded-full bg-red px-6 font-bold text-white">{d.search}</button>
        </div>
        <details open={!!(sp.cat || sp.dist || sp.from || sp.to || sp.all)} className="rounded border border-line p-3">
          <summary className="cursor-pointer text-sm font-bold">{d.filters}</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <select name="cat" defaultValue={sp.cat ?? ""} className={f} aria-label={d.allCategories}><option value="">{d.allCategories}</option>{cats.map((c) => <option key={c.id} value={c.id}>{localName(c.names, lang)}</option>)}</select>
            <select name="dist" defaultValue={sp.dist ?? ""} className={f} aria-label={d.allDistricts}><option value="">{d.allDistricts}</option>{districts.map((x) => <option key={x.id} value={x.id}>{localName(x.names, lang)}</option>)}</select>
            <label className="text-sm">{d.dateFrom} <input type="date" name="from" defaultValue={sp.from} className={`${f} w-full`} /></label>
            <label className="text-sm">{d.dateTo} <input type="date" name="to" defaultValue={sp.to} className={`${f} w-full`} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="all" value="1" defaultChecked={!!sp.all} /> {d.allLanguages}</label>
          </div>
        </details>
      </form>
      {!active && topics.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2"><span className="text-sm font-black uppercase text-red">/ {d.trending}</span>
          {topics.map((x) => <Link key={x.tag} href={`/${lang}/tag/${encodeURIComponent(x.tag)}`} className="rounded-full bg-soft px-3 py-1 text-sm font-semibold hover:bg-red hover:text-white">#{x.tag}</Link>)}
        </div>
      )}
      {active && (
        <div className="mt-6">
          <p className="text-sm text-muted">{d.results}: {results.length}</p>
          {results.length === 0 ? <p className="mt-6">{d.noResults}</p> : (
            <ul className="mt-4 divide-y divide-line">
              {results.map((r) => (
                <li key={r.id} className="py-4"><Link href={articlePath(r)} className="group">
                  <h2 className="text-lg font-bold group-hover:text-red">{r.headline}</h2>
                  {r.summary && <p className="mt-1 text-muted">{r.summary}</p>}
                  <p className="mt-1 text-xs text-muted">{r.language_code.toUpperCase()} · {formatDate(r.published_at, lang)}</p>
                </Link></li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
