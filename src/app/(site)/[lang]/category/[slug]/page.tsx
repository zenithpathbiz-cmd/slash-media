import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState, GridCard } from "@/components/site/ArticleCard";
import { getCategories, listArticles } from "@/lib/data";
import { localName } from "@/lib/i18n";

export const revalidate = 60;
export async function generateStaticParams() {
  return []; // rendered on first request, then cached (ISR)
}
type P = { params: Promise<{ lang: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang, slug } = await params;
  const c = (await getCategories()).find((x) => x.slug === slug);
  return c ? { title: localName(c.names, lang), alternates: { canonical: `/${lang}/category/${slug}` } } : {};
}

export default async function CategoryPage({ params }: P) {
  const { lang, slug } = await params;
  const cats = await getCategories();
  const c = cats.find((x) => x.slug === slug);
  if (!c) notFound();
  const items = await listArticles({ lang, categoryId: c.id, limit: 36 });
  return (
    <section>
      <h1 className="slash-title mb-6 text-3xl">{localName(c.names, lang)}</h1>
      {items.length ? <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{items.map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div> : <EmptyState lang={lang} />}
    </section>
  );
}
