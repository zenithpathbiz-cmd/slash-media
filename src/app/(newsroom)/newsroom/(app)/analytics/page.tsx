import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { daysAgoDate } from "@/lib/time";

export default async function Analytics({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const { days: d = "14" } = await searchParams;
  const days = [7, 14, 30, 90].includes(Number(d)) ? Number(d) : 14;
  const { db } = await requireNewsroom("analytics.view");
  const since = daysAgoDate(days);
  const [{ data: daily }, { data: districts }] = await Promise.all([
    db.from("article_views_daily").select("day,views,article:articles(id,headline,language_code,location_id,author_id,byline)").gte("day", since).limit(20000),
    db.from("geographic_locations").select("id,names").eq("level", "district"),
  ]);
  type Row = { day: string; views: number; article: { id: string; headline: string; language_code: string; location_id: string | null; byline: string | null } | null };
  const rows = (daily ?? []) as unknown as Row[];
  const sum = (key: (r: Row) => string | null | undefined) => {
    const m = new Map<string, number>();
    rows.forEach((r) => { const k = key(r); if (k) m.set(k, (m.get(k) ?? 0) + r.views); });
    return [...m.entries()].sort((a, b) => b[1] - a[1]);
  };
  const total = rows.reduce((s, r) => s + r.views, 0);
  const byDay = sum((r) => r.day).sort((a, b) => a[0].localeCompare(b[0]));
  const max = Math.max(1, ...byDay.map(([, v]) => v));
  const byArticle = sum((r) => r.article?.id).slice(0, 15);
  const headline = (id: string) => rows.find((r) => r.article?.id === id)?.article;
  const byLang = sum((r) => r.article?.language_code);
  const byDistrict = sum((r) => r.article?.location_id).slice(0, 10);
  const byReporter = sum((r) => r.article?.byline).slice(0, 10);
  const dname = (id: string) => (districts ?? []).find((x) => x.id === id)?.names?.en ?? "—";
  return (
    <>
      <PageTitle action={<nav className="flex gap-1 text-sm">{[7, 14, 30, 90].map((n) => <Link key={n} href={`?days=${n}`} className={`rounded-full px-3 py-1 font-bold ${n === days ? "bg-ink text-white" : "bg-white"}`}>{n}d</Link>)}</nav>}>Analytics</PageTitle>
      <div className="mb-6 rounded-lg bg-white p-5 shadow-sm">
        <p className="text-4xl font-black">{total.toLocaleString("en-IN")}</p><p className="text-sm text-gray-600">article views in the last {days} days (one per reader session)</p>
        <div className="mt-4 flex h-32 items-end gap-1" role="img" aria-label="Views per day">
          {byDay.map(([day, v]) => <div key={day} title={`${day}: ${v}`} className="flex-1 rounded-t bg-red" style={{ height: `${(v / max) * 100}%` }} />)}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg bg-white p-5 shadow-sm"><h2 className="mb-3 font-black uppercase">Top stories</h2>
          <ol className="space-y-2 text-sm">{byArticle.map(([id, v], i) => <li key={id} className="flex justify-between gap-3"><Link href={`/newsroom/articles/${id}`} className="hover:text-red">{i + 1}. {headline(id)?.headline}</Link><strong>{v}</strong></li>)}</ol>
        </section>
        <section className="rounded-lg bg-white p-5 shadow-sm"><h2 className="mb-3 font-black uppercase">Language editions</h2><Bars data={byLang} label={(k) => k} /></section>
        <section className="rounded-lg bg-white p-5 shadow-sm"><h2 className="mb-3 font-black uppercase">Districts</h2><Bars data={byDistrict} label={dname} /></section>
        <section className="rounded-lg bg-white p-5 shadow-sm"><h2 className="mb-3 font-black uppercase">Reporters (by byline)</h2><Bars data={byReporter} label={(k) => k} /></section>
      </div>
    </>
  );
}

function Bars({ data, label }: { data: [string, number][]; label: (k: string) => string }) {
  return (
    <ul className="space-y-2">{data.map(([k, v]) => (
      <li key={k}><div className="flex justify-between text-sm"><span>{label(k)}</span><strong>{v.toLocaleString("en-IN")}</strong></div>
        <div className="h-2 rounded bg-gray-100"><div className="h-2 rounded bg-red" style={{ width: `${(v / (data[0]?.[1] || 1)) * 100}%` }} /></div></li>
    ))}{!data.length && <li className="text-sm text-gray-400">No data yet.</li>}</ul>
  );
}
