import type { Metadata } from "next";
import { EmptyState, GridCard } from "@/components/site/ArticleCard";
import { getCategories, listArticles } from "@/lib/data";
import { t } from "@/lib/i18n";

export const revalidate = 120;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ lang: string; tag: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang, tag } = await params;
  return { title: `#${decodeURIComponent(tag)}`, alternates: { canonical: `/${lang}/tag/${tag}` } };
}

export default async function TagPage({ params }: P) {
  const { lang, tag } = await params;
  const name = decodeURIComponent(tag);
  const [items, cats] = await Promise.all([listArticles({ lang, tag: name, limit: 48 }), getCategories()]);
  return (
    <section>
      <p className="text-sm font-bold uppercase text-red">{t(lang).tag}</p>
      <h1 className="slash-title mb-6 text-3xl">#{name}</h1>
      {items.length ? <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{items.map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div> : <EmptyState lang={lang} />}
    </section>
  );
}
