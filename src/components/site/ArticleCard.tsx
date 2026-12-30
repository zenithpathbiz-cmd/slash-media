import Link from "next/link";
import { articlePath, type ArticleCard as Card, type Category } from "@/lib/data";
import { formatDate, localName, t } from "@/lib/i18n";

function Kicker({ a, cats, lang }: { a: Card; cats: Category[]; lang: string }) {
  const cat = cats.find((c) => c.id === a.category_id);
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wide">
      {a.is_breaking && <span className="bg-red px-1.5 py-0.5 text-white">{t(lang).breaking}</span>}
      {a.is_sponsored && <span className="border border-muted px-1.5 py-0.5 text-muted">{t(lang).sponsored}</span>}
      {cat && <span className="text-red">{localName(cat.names, lang)}</span>}
    </div>
  );
}

export function LeadCard({ a, cats, lang }: { a: Card; cats: Category[]; lang: string }) {
  return (
    <article className="group">
      <Link href={articlePath(a)} className="block">
        {a.cover_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.cover_image_url} alt="" className="mb-4 aspect-[16/9] w-full rounded object-cover" fetchPriority="high" />
        )}
        <Kicker a={a} cats={cats} lang={lang} />
        <h2 className="mt-2 font-[family-name:var(--font-display)] text-2xl font-extrabold leading-tight group-hover:text-red md:text-4xl">{a.headline}</h2>
        {a.summary && <p className="mt-3 text-lg text-muted">{a.summary}</p>}
        <p className="mt-3 text-sm text-muted">{a.byline ? `${a.byline} · ` : ""}{formatDate(a.published_at, lang)}</p>
      </Link>
    </article>
  );
}

export function GridCard({ a, cats, lang }: { a: Card; cats: Category[]; lang: string }) {
  return (
    <article className="group">
      <Link href={articlePath(a)} className="block">
        {a.cover_image_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={a.cover_image_url} alt="" loading="lazy" className="mb-3 aspect-[16/10] w-full rounded object-cover" />
        )}
        <Kicker a={a} cats={cats} lang={lang} />
        <h3 className="mt-1.5 text-lg font-bold leading-snug group-hover:text-red">{a.headline}</h3>
        <p className="mt-1.5 text-xs text-muted">{formatDate(a.published_at, lang)}</p>
      </Link>
    </article>
  );
}

export function ListCard({ a, lang, index }: { a: Card; lang: string; index?: number }) {
  return (
    <article className="group flex gap-3 border-b border-line py-3 last:border-0">
      {index !== undefined && <span className="font-[family-name:var(--font-display)] text-3xl font-black text-red/80">{index + 1}</span>}
      <Link href={articlePath(a)} className="flex-1">
        <h3 className="font-semibold leading-snug group-hover:text-red">{a.headline}</h3>
        <p className="mt-1 text-xs text-muted">{formatDate(a.published_at, lang)}</p>
      </Link>
      {a.cover_image_url && index === undefined && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.cover_image_url} alt="" loading="lazy" className="h-16 w-24 shrink-0 rounded object-cover" />
      )}
    </article>
  );
}

export function EmptyState({ lang }: { lang: string }) {
  return <p className="rounded border border-dashed border-line bg-soft p-8 text-center text-muted">{t(lang).noArticles}</p>;
}
