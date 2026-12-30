import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, ListCard } from "@/components/site/ArticleCard";
import { listArticles } from "@/lib/data";
import { formatDate, t } from "@/lib/i18n";
import { todayIST } from "@/lib/time";

export const metadata: Metadata = { title: "Archive" };

function shift(day: string, n: number) { const d = new Date(`${day}T12:00:00+05:30`); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }

export default async function Archive({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<{ date?: string }> }) {
  const { lang } = await params;
  const { date } = await searchParams;
  const today = todayIST();
  const day = date && /^\d{4}-\d{2}-\d{2}$/.test(date) && date <= today ? date : today;
  const d = t(lang);
  const items = await listArticles({ lang, day, limit: 200 });
  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="slash-title mb-4 text-3xl">{d.archive}</h1>
      <form className="mb-6 flex flex-wrap items-center gap-2">
        <Link href={`?date=${shift(day, -1)}`} className="rounded-full border-2 border-ink px-3 py-1.5 text-sm font-bold">← {d.prevDay}</Link>
        <input type="date" name="date" defaultValue={day} max={today} className="rounded border-2 border-ink px-3 py-1.5" aria-label={d.archive} />
        <button className="rounded-full bg-ink px-4 py-1.5 text-sm font-bold text-white">{d.apply}</button>
        {day < today && <Link href={`?date=${shift(day, 1)}`} className="rounded-full border-2 border-ink px-3 py-1.5 text-sm font-bold">{d.nextDay} →</Link>}
      </form>
      <p className="mb-2 font-bold">{formatDate(`${day}T12:00:00+05:30`, lang, false)}</p>
      {items.length ? items.map((a) => <ListCard key={a.id} a={a} lang={lang} />) : <EmptyState lang={lang} />}
    </section>
  );
}
