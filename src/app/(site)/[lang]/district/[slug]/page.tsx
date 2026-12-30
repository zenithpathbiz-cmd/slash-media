import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { EmptyState, GridCard } from "@/components/site/ArticleCard";
import { getCategories, getDistricts, listArticles } from "@/lib/data";
import { localName, t } from "@/lib/i18n";

export const revalidate = 60;
export async function generateStaticParams() {
  return []; // rendered on first request, then cached (ISR)
}
type P = { params: Promise<{ lang: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang, slug } = await params;
  const x = (await getDistricts()).find((y) => y.slug === slug);
  return x ? { title: localName(x.names, lang), alternates: { canonical: `/${lang}/district/${slug}` } } : {};
}

export default async function DistrictPage({ params }: P) {
  const { lang, slug } = await params;
  const [districts, cats] = await Promise.all([getDistricts(), getCategories()]);
  const x = districts.find((y) => y.slug === slug);
  if (!x) notFound();
  const items = await listArticles({ lang, locationId: x.id, limit: 36 });
  return (
    <section>
      <p className="text-sm font-bold uppercase text-red">{t(lang).districts}</p>
      <h1 className="slash-title mb-6 text-3xl">{localName(x.names, lang)}</h1>
      {items.length ? <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{items.map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div> : <EmptyState lang={lang} />}
      <p className="mt-8"><Link href={`/${lang}/tip`} className="font-bold text-red underline">{t(lang).tipTitle} →</Link></p>
    </section>
  );
}
