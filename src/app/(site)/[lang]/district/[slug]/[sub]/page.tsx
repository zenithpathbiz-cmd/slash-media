import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, GridCard } from "@/components/site/ArticleCard";
import { articlesInLocation, getAllLocations, getCategories, type Location } from "@/lib/data";
import { localName } from "@/lib/i18n";

export const revalidate = 60;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ lang: string; slug: string; sub: string }> };

const LEVEL: Record<string, string> = { subdivision: "Subdivision · अनुमंडल", block: "Block · प्रखंड", panchayat: "Panchayat · पंचायत", village: "Village · गाँव" };

function find(locations: Location[], district: string, sub: string) {
  const d = locations.find((y) => y.level === "district" && y.slug === district);
  if (!d) return null;
  const inside = (id: string | null): boolean => !!id && (id === d.id || inside(locations.find((l) => l.id === id)?.parent_id ?? null));
  const place = locations.find((y) => y.slug === sub && inside(y.parent_id));
  return place ? { d, place } : null;
}

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang, slug, sub } = await params;
  const r = find(await getAllLocations(), slug, sub);
  return r ? { title: `${localName(r.place.names, lang)}, ${localName(r.d.names, lang)}`, alternates: { canonical: `/${lang}/district/${slug}/${sub}` } } : {};
}

export default async function SubLocation({ params }: P) {
  const { lang, slug, sub } = await params;
  const [locations, cats] = await Promise.all([getAllLocations(), getCategories()]);
  const r = find(locations, slug, sub);
  if (!r) notFound();
  const children = locations.filter((y) => y.parent_id === r.place.id);
  const items = await articlesInLocation(r.place.id, lang, 36);
  return (
    <section>
      <nav className="mb-2 text-sm text-muted"><Link href={`/${lang}/district/${slug}`} className="hover:text-red">{localName(r.d.names, lang)}</Link> <span className="text-red">/</span> {LEVEL[r.place.level] ?? r.place.level}</nav>
      <h1 className="slash-title mb-4 text-3xl">{localName(r.place.names, lang)}</h1>
      {children.length > 0 && <ul className="mb-6 flex flex-wrap gap-2">{children.map((c) => <li key={c.id}><Link href={`/${lang}/district/${slug}/${c.slug}`} className="inline-block rounded-full bg-soft px-3 py-1 text-sm font-semibold hover:bg-red hover:text-white">{localName(c.names, lang)}</Link></li>)}</ul>}
      {items.length ? <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{items.map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div> : <EmptyState lang={lang} />}
    </section>
  );
}
