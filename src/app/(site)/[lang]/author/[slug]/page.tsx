import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState, GridCard } from "@/components/site/ArticleCard";
import { authorCard, getCategories, listArticles } from "@/lib/data";
import { SITE_URL } from "@/lib/env";
import { t } from "@/lib/i18n";

export const revalidate = 300;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ lang: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang, slug } = await params;
  const a = await authorCard({ slug });
  return a ? { title: a.name, description: a.bio ?? undefined, alternates: { canonical: `/${lang}/author/${slug}` } } : {};
}

export default async function AuthorPage({ params }: P) {
  const { lang, slug } = await params;
  const author = await authorCard({ slug });
  if (!author) notFound();
  const [items, cats] = await Promise.all([listArticles({ lang, authorId: author.id, limit: 48 }), getCategories()]);
  const ld = { "@context": "https://schema.org", "@type": "Person", name: author.name, description: author.bio ?? undefined, jobTitle: author.role_name,
    worksFor: { "@type": "NewsMediaOrganization", name: "SLASH Media Network" }, url: `${SITE_URL}/${lang}/author/${slug}`, image: author.avatar_url ?? undefined };
  return (
    <div className="space-y-8">
      <header className="flex items-center gap-5 border-b-4 border-ink pb-6">
        {author.avatar_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={author.avatar_url} alt="" className="size-24 rounded-full object-cover" />
        ) : <div className="flex size-24 items-center justify-center rounded-full bg-red text-4xl font-black text-white">{author.name.slice(0, 1)}</div>}
        <div>
          <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold">{author.name}</h1>
          <p className="font-semibold text-red">{author.role_name} · SLASH</p>
          {author.bio && <p className="mt-2 max-w-2xl text-muted">{author.bio}</p>}
        </div>
      </header>
      <h2 className="slash-title">{t(lang).storiesBy} {author.name}</h2>
      {items.length ? <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{items.map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div> : <EmptyState lang={lang} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
    </div>
  );
}
