import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ListCard } from "@/components/site/ArticleCard";
import { ReaderTools } from "@/components/site/ReaderTools";
import { ShareButtons } from "@/components/site/ShareButtons";
import { AdSlot } from "@/components/site/AdSlot";
import { ViewTracker } from "@/components/site/ViewTracker";
import { SaveButton } from "@/components/site/SaveButton";
import { StoryBody, type RelatedMap } from "@/components/site/StoryBody";
import { parseBlocks, relatedSlugs } from "@/lib/blocks";
import { publicClient } from "@/lib/supabase/public";
import { FactCheckCard, Gallery, VideoEmbed, youtubeId } from "@/components/site/StoryParts";
import { articlePath, authorCard, getArticle, getCategories, getDistricts, getLanguages, getTranslations, listArticles, resolveRedirect } from "@/lib/data";
import { SITE_URL } from "@/lib/env";
import { formatDate, localName, readingMinutes, t } from "@/lib/i18n";

export const revalidate = 60;
export async function generateStaticParams() {
  return []; // rendered on first request, then cached (ISR)
}
type P = { params: Promise<{ lang: string; slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang, slug } = await params;
  const a = await getArticle(lang, slug);
  if (!a) return {};
  const [translations, langs] = await Promise.all([getTranslations(a.translation_group), getLanguages()]);
  const hl = (code: string) => langs.find((l) => l.code === code)?.hreflang ?? code;
  return {
    title: a.seo_title || a.headline,
    description: a.seo_description || a.summary || undefined,
    alternates: {
      canonical: articlePath(a),
      languages: Object.fromEntries(translations.map((x) => [hl(x.language_code), articlePath(x)])),
    },
    openGraph: {
      type: "article", title: a.headline, description: a.summary ?? undefined, url: articlePath(a),
      images: a.cover_image_url ? [a.cover_image_url] : ["/slash-logo.png"],
      publishedTime: a.published_at, modifiedTime: a.updated_at,
    },
    twitter: { card: "summary_large_image" },
  };
}

export default async function ArticlePage({ params }: P) {
  const { lang, slug } = await params;
  const a = await getArticle(lang, slug);
  if (!a) {
    const r = await resolveRedirect(`/${lang}/news/${decodeURIComponent(slug)}`);
    if (r) permanentRedirect(encodeURI(r.to_path));
    notFound();
  }
  const d = t(lang);
  const author = a.author_id ? await authorCard({ id: a.author_id }) : null;
  const slugs = relatedSlugs(parseBlocks(a.body));
  const relatedMap: RelatedMap = {};
  if (slugs.length) {
    const { data } = await publicClient()!.from("live_articles").select("language_code,slug,headline,cover_image_url").eq("language_code", lang).in("slug", slugs);
    (data ?? []).forEach((r) => { relatedMap[r.slug] = { href: articlePath(r), headline: r.headline, image: r.cover_image_url }; });
  }
  const [cats, districts, translations, langs] = await Promise.all([getCategories(), getDistricts(), getTranslations(a.translation_group), getLanguages()]);
  const cat = cats.find((c) => c.id === a.category_id);
  const place = districts.find((x) => x.id === a.location_id);
  const related = cat ? (await listArticles({ lang, categoryId: cat.id, limit: 5, excludeIds: [a.id] })) : [];
  const url = `${SITE_URL}${articlePath(a)}`;
  const others = translations.filter((x) => x.language_code !== lang);
  const wasUpdated = new Date(a.updated_at).getTime() - new Date(a.published_at).getTime() > 5 * 60_000;

  const ld = {
    "@context": "https://schema.org", "@type": "NewsArticle", headline: a.headline, description: a.summary ?? undefined,
    image: a.cover_image_url ? [a.cover_image_url] : undefined, datePublished: a.published_at, dateModified: a.updated_at,
    inLanguage: langs.find((l) => l.code === lang)?.hreflang ?? lang, mainEntityOfPage: url,
    author: a.byline ? [{ "@type": "Person", name: a.byline, url: author ? `${SITE_URL}/${lang}/author/${author.slug}` : undefined }] : undefined,
    publisher: { "@type": "NewsMediaOrganization", name: "SLASH Media Network", logo: { "@type": "ImageObject", url: `${SITE_URL}/slash-logo.png` } },
    articleSection: cat ? localName(cat.names, lang) : undefined, keywords: a.tags?.join(", ") || undefined,
  };
  const verdictRating: Record<string, number> = { true: 5, mostly_true: 4, misleading: 2, false: 1, unverified: 3 };
  const claimReview = a.article_type === "fact_check" && a.fact_check?.claim ? {
    "@context": "https://schema.org", "@type": "ClaimReview", url, claimReviewed: a.fact_check.claim, datePublished: a.published_at,
    author: { "@type": "Organization", name: "SLASH FactCheck" },
    itemReviewed: { "@type": "Claim", author: a.fact_check.claimant ? { "@type": "Person", name: a.fact_check.claimant } : undefined },
    reviewRating: { "@type": "Rating", ratingValue: verdictRating[a.fact_check.verdict] ?? 3, bestRating: 5, worstRating: 1, alternateName: a.fact_check.verdict.replace("_", " ") },
  } : null;
  const crumbs = {
    "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: d.home, item: `${SITE_URL}/${lang}` },
      ...(cat ? [{ "@type": "ListItem", position: 2, name: localName(cat.names, lang), item: `${SITE_URL}/${lang}/category/${cat.slug}` }] : []),
      { "@type": "ListItem", position: cat ? 3 : 2, name: a.headline, item: url },
    ],
  };

  return (
    <div className="grid gap-10 lg:grid-cols-12">
      <article className="lg:col-span-8">
        <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted">
          <Link href={`/${lang}`} className="hover:text-red">{d.home}</Link>
          {cat && <> <span className="text-red">/</span> <Link href={`/${lang}/category/${cat.slug}`} className="hover:text-red">{localName(cat.names, lang)}</Link></>}
          {place && <> <span className="text-red">/</span> <Link href={`/${lang}/district/${place.slug}`} className="hover:text-red">{localName(place.names, lang)}</Link></>}
        </nav>
        {a.is_retracted && (
          <div role="alert" className="mb-4 rounded border-2 border-red bg-red/5 p-4">
            <p className="font-black uppercase text-red">/ Retracted · वापस ली गई</p>
            {a.retraction_note && <p className="mt-1 text-sm">{a.retraction_note}</p>}
          </div>
        )}
        {a.is_sponsored && <p className="mb-3 inline-block border-2 border-ink px-2 py-0.5 text-xs font-black uppercase">{d.sponsored}</p>}
        {a.is_breaking && <p className="mb-3 ms-2 inline-block bg-red px-2 py-0.5 text-xs font-black uppercase text-white">{d.breaking}</p>}
        <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold leading-tight md:text-5xl">{a.headline}</h1>
        {a.subheadline && <p className="mt-4 text-xl text-muted">{a.subheadline}</p>}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-y border-line py-3 text-sm">
          <div>
            {a.byline && (author ? <Link href={`/${lang}/author/${author.slug}`} className="font-bold hover:text-red">{a.byline}</Link> : <p className="font-bold">{a.byline}</p>)}
            <p className="text-muted">
              {d.published}: <time dateTime={a.published_at}>{formatDate(a.published_at, lang)}</time>
              {wasUpdated && <> · {d.updated}: <time dateTime={a.updated_at}>{formatDate(a.updated_at, lang)}</time></>}
              {" · "}{readingMinutes(a.body)} {d.minRead}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2"><SaveButton path={articlePath(a)} headline={a.headline} label={d.save} savedLabel={d.savedOne} /><ReaderTools /></div>
        </div>

        {a.cover_image_url && (
          <figure className="my-6">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={a.cover_image_url} alt={a.cover_caption ?? ""} className="w-full rounded" fetchPriority="high" />
            {(a.cover_caption || a.cover_credit) && (
              <figcaption className="mt-2 text-sm text-muted">{a.cover_caption}{a.cover_credit && <span className="ms-1 italic">— {a.cover_credit}</span>}</figcaption>
            )}
          </figure>
        )}

        {a.article_type === "opinion" && <p className="my-4 rounded bg-soft p-3 text-sm italic text-muted">{d.opinionNote}</p>}
        {a.video_url && youtubeId(a.video_url) && <VideoEmbed url={a.video_url} title={a.headline} />}
        {a.summary && <p className="my-6 border-s-4 border-red ps-4 text-lg font-semibold">{a.summary}</p>}
        {a.article_type === "fact_check" && a.fact_check && <FactCheckCard fc={a.fact_check} d={d} />}
        <StoryBody body={a.body} related={relatedMap} ad={{ lang, locationId: a.location_id, categoryId: a.category_id }} />
        {!a.is_sponsored && <AdSlot slot="sidebar" lang={lang} locationId={a.location_id} categoryId={a.category_id} />}
        {a.gallery?.length > 0 && <Gallery items={a.gallery} label={d.gallery} />}
        {a.tags?.length > 0 && (
          <ul className="mt-6 flex flex-wrap gap-2">{a.tags.map((tag) => <li key={tag}><Link href={`/${lang}/tag/${encodeURIComponent(tag)}`} className="rounded-full bg-soft px-3 py-1 text-sm font-semibold hover:bg-red hover:text-white">#{tag}</Link></li>)}</ul>
        )}

        {a.source_attribution && <p className="mt-6 text-sm text-muted"><strong>{d.source}:</strong> {a.source_attribution}</p>}
        {a.is_ai_generated && (
          <p className="mt-3 rounded border border-line bg-soft p-3 text-sm text-muted">
            <strong>{lang === "en" ? "AI-assisted story" : lang === "ur" ? "اے آئی کی مدد سے تیار خبر" : "एआई की मदद से तैयार खबर"}:</strong>{" "}
            {lang === "en"
              ? "Written by the SLASH AI Desk from the sources named above and cross-checked against them. Spotted an error? Tell us through the tip page."
              : lang === "ur"
                ? "یہ خبر SLASH AI ڈیسک نے اوپر دیے گئے ذرائع سے لکھی اور ان سے جانچی ہے۔ غلطی دکھے تو ہمیں بتائیں۔"
                : "यह खबर SLASH AI डेस्क ने ऊपर दिए गए स्रोतों के आधार पर लिखी है और उन्हीं से मिलान किया है। कोई गलती दिखे तो टिप पेज से हमें बताएँ।"}
          </p>
        )}
        {a.corrections?.length > 0 && (
          <section className="mt-6 rounded border border-line bg-soft p-4 text-sm">
            <h2 className="font-bold">{d.corrections}</h2>
            <ul className="mt-2 space-y-1">{a.corrections.map((c, i) => <li key={i}><time className="text-muted">{c.date}</time> — {c.note}</li>)}</ul>
          </section>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t-4 border-ink pt-4">
          <ShareButtons url={url} title={a.headline} label={d.share} />
          <Link href={`/${lang}/tip?error=${encodeURIComponent(a.slug)}`} className="text-sm font-semibold text-muted underline hover:text-red">{d.reportError}</Link>
        </div>

        {others.length > 0 && (
          <section className="mt-8">
            <h2 className="slash-title mb-3">{d.otherLanguages}</h2>
            <ul className="flex flex-wrap gap-2">
              {others.map((x) => {
                const l = langs.find((y) => y.code === x.language_code);
                return <li key={x.language_code}><Link href={articlePath(x)} hrefLang={l?.hreflang} lang={l?.hreflang} dir={l?.dir} className="inline-block rounded-full border-2 border-ink px-3 py-1 text-sm font-semibold hover:bg-red hover:text-white">{l?.native_name ?? x.language_code}</Link></li>;
              })}
            </ul>
          </section>
        )}
      </article>
      <aside className="lg:col-span-4">
        {related.length > 0 && <><h2 className="slash-title mb-3">{d.related}</h2>{related.map((r) => <ListCard key={r.id} a={r} lang={lang} />)}</>}
      </aside>
      <ViewTracker id={a.id} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs).replace(/</g, "\\u003c") }} />
      {claimReview && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(claimReview).replace(/</g, "\\u003c") }} />}
    </div>
  );
}
