import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, GridCard, LeadCard } from "@/components/site/ArticleCard";
import { getCategories, getVerticals, listForVertical } from "@/lib/data";
import { localName, t } from "@/lib/i18n";

export const revalidate = 60;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ lang: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang, slug } = await params;
  const v = (await getVerticals()).find((x) => x.slug === slug);
  return v ? { title: localName(v.names, lang), description: localName(v.description, lang), alternates: { canonical: `/${lang}/v/${slug}` } } : {};
}

export default async function VerticalPage({ params }: P) {
  const { lang, slug } = await params;
  const verticals = await getVerticals();
  const v = verticals.find((x) => x.slug === slug);
  if (!v) notFound();
  const [items, cats] = await Promise.all([listForVertical(v, lang, 37), getCategories()]);
  return (
    <div className="space-y-10">
      <header className="-mx-4 -mt-6 bg-ink px-4 py-10 text-white">
        <div className="mx-auto max-w-7xl">
          <p className="font-[family-name:var(--font-display)] text-4xl font-black md:text-6xl"><span className="text-red">/</span>{localName(v.names, lang).replace(/^SLASH\s*/i, "").replace(/^स्लैश\s*/, "")}</p>
          <p className="mt-2 text-lg text-white/70">{localName(v.description, lang)}</p>
          <nav className="mt-6 flex gap-2 overflow-x-auto pb-1 text-sm">
            {verticals.map((x) => <Link key={x.slug} href={`/${lang}/v/${x.slug}`} className={`shrink-0 rounded-full border px-3 py-1 ${x.slug === slug ? "border-red bg-red" : "border-white/30 hover:border-red"}`}>{localName(x.names, lang)}</Link>)}
          </nav>
        </div>
      </header>
      {!items.length ? <EmptyState lang={lang} /> : (
        <>
          <LeadCard a={items[0]} cats={cats} lang={lang} />
          <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{items.slice(1).map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div>
        </>
      )}
      <p className="text-sm text-muted">{t(lang).tagline}</p>
    </div>
  );
}
