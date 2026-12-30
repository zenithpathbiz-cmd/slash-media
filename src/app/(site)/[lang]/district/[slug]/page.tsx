import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, GridCard } from "@/components/site/ArticleCard";
import { articlesInLocation, getAllLocations, getCategories } from "@/lib/data";
import { localName, t } from "@/lib/i18n";

export const revalidate = 60;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ lang: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang, slug } = await params;
  const x = (await getAllLocations()).find((y) => y.level === "district" && y.slug === slug);
  return x ? { title: localName(x.names, lang), alternates: { canonical: `/${lang}/district/${slug}` } } : {};
}

export default async function DistrictPage({ params }: P) {
  const { lang, slug } = await params;
  const [locations, cats] = await Promise.all([getAllLocations(), getCategories()]);
  const x = locations.find((y) => y.level === "district" && y.slug === slug);
  if (!x) notFound();
  const children = locations.filter((y) => y.parent_id === x.id);
  const items = await articlesInLocation(x.id, lang, 36);
  return (
    <section>
      <p className="text-sm font-bold uppercase text-red">{t(lang).districts}</p>
      <h1 className="slash-title mb-4 text-3xl">{localName(x.names, lang)}</h1>
      {children.length > 0 && (
        <ul className="mb-6 flex flex-wrap gap-2">
          {children.map((c) => <li key={c.id}><Link href={`/${lang}/district/${slug}/${c.slug}`} className="inline-block rounded-full bg-soft px-3 py-1 text-sm font-semibold hover:bg-red hover:text-white">{localName(c.names, lang)}</Link></li>)}
        </ul>
      )}
      {items.length ? <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{items.map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div> : <EmptyState lang={lang} />}
      <p className="mt-8"><Link href={`/${lang}/tip`} className="font-bold text-red underline">{t(lang).tipTitle} →</Link></p>
    </section>
  );
}
