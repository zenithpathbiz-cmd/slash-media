import Link from "next/link";
import { EmptyState, GridCard, LeadCard, ListCard } from "./ArticleCard";
import { NewsletterForm } from "./NewsletterForm";
import {
  articlesInLocation, getCategories, listForVertical, getDistricts, getVerticals, listArticles, mostRead, trendingTopics,
  type ArticleCard, type Category, type Section,
} from "@/lib/data";
import { localName, t } from "@/lib/i18n";

type Ctx = { lang: string; cats: Category[]; used: Set<string> };

function Title({ title, href }: { title: string; href?: string }) {
  if (!title) return null;
  return <h2 className="slash-title mb-5">{href ? <Link href={href} className="hover:text-red">{title}</Link> : title}</h2>;
}

function Items({ items, layout, ctx }: { items: ArticleCard[]; layout: Section["layout"]; ctx: Ctx }) {
  const { lang, cats } = ctx;
  if (layout === "list") return <div>{items.map((a, i) => <ListCard key={a.id} a={a} lang={lang} index={i} />)}</div>;
  if (layout === "strip") return (
    <div className="-mx-4 flex snap-x gap-5 overflow-x-auto px-4 pb-2 [scrollbar-width:thin]">
      {items.map((a) => <div key={a.id} className="w-64 shrink-0 snap-start"><GridCard a={a} cats={cats} lang={lang} /></div>)}
    </div>
  );
  if (layout === "feature" && items.length) return (
    <div className="grid gap-8 lg:grid-cols-12">
      <div className="lg:col-span-7"><LeadCard a={items[0]} cats={cats} lang={lang} /></div>
      <div className="space-y-6 lg:col-span-5">{items.slice(1).map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div>
    </div>
  );
  return <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">{items.map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div>;
}

/** Fetch stories for a section, skipping ones already shown higher on the page. */
async function storiesFor(s: Section, ctx: Ctx): Promise<{ items: ArticleCard[]; title: string; href?: string }> {
  const { lang, cats, used } = ctx;
  const d = t(lang);
  const n = s.item_limit;
  const fetchN = n + used.size;
  const own = localName(s.title, lang);
  // Lead stories are not repeated further down; other sections may share stories.
  const take = (rows: ArticleCard[]) => {
    const out = rows.filter((a) => !used.has(a.id)).slice(0, n);
    if (s.section_type === "lead") out.forEach((a) => used.add(a.id));
    return out;
  };
  switch (s.section_type) {
    case "lead": {
      const featured = await listArticles({ lang, featured: true, limit: n });
      const latest = featured.length >= n ? [] : await listArticles({ lang, limit: n * 2 });
      return { items: take([...featured, ...latest.filter((a) => !featured.some((f) => f.id === a.id))]), title: own };
    }
    case "latest": return { items: take(await listArticles({ lang, limit: fetchN })), title: own || d.latest };
    case "most_read": return { items: take(await mostRead(lang, fetchN)), title: own || d.topNews };
    case "editors_picks": return { items: take(await listArticles({ lang, editorsPick: true, limit: fetchN })), title: own || d.editorsPicks };
    case "category": {
      const c = cats.find((x) => x.slug === s.filter_value);
      if (!c) return { items: [], title: "" };
      return { items: take(await listArticles({ lang, categoryId: c.id, limit: fetchN })), title: own || localName(c.names, lang), href: `/${lang}/category/${c.slug}` };
    }
    case "story_type": {
      const v = (await getVerticals()).find((x) => x.article_types.includes(s.filter_value ?? ""));
      return { items: take(await listArticles({ lang, types: [s.filter_value ?? ""], limit: fetchN })), title: own, href: v ? `/${lang}/v/${v.slug}` : undefined };
    }
    case "tag": return { items: take(await listArticles({ lang, tag: s.filter_value ?? "", limit: fetchN })), title: own || `#${s.filter_value}`, href: `/${lang}/tag/${encodeURIComponent(s.filter_value ?? "")}` };
    case "location": {
      const x = (await getDistricts()).find((y) => y.slug === s.filter_value);
      if (!x) return { items: [], title: "" };
      return { items: take(await articlesInLocation(x.id, lang, fetchN)), title: own || localName(x.names, lang), href: `/${lang}/district/${x.slug}` };
    }
    case "vertical": {
      const v = (await getVerticals()).find((y) => y.slug === s.filter_value);
      if (!v) return { items: [], title: "" };
      return { items: take(await listForVertical(v, lang, fetchN)), title: own || localName(v.names, lang), href: `/${lang}/v/${v.slug}` };
    }
  }
  return { items: [], title: own };
}

export async function SectionBlock({ s, ctx }: { s: Section; ctx: Ctx }) {
  const { lang } = ctx;
  const d = t(lang);
  const own = localName(s.title, lang);

  if (s.section_type === "trending_topics") {
    const topics = await trendingTopics(lang, s.item_limit);
    if (!topics.length) return null;
    return (
      <section aria-label={own || d.trending} className="flex flex-wrap items-center gap-2">
        <span className="me-1 text-sm font-black uppercase text-red">/ {own || d.trending}</span>
        {topics.map((x) => <Link key={x.tag} href={`/${lang}/tag/${encodeURIComponent(x.tag)}`} className="rounded-full bg-soft px-3 py-1 text-sm font-semibold hover:bg-red hover:text-white">#{x.tag}</Link>)}
      </section>
    );
  }
  if (s.section_type === "districts") {
    const districts = (await getDistricts()).slice(0, s.item_limit);
    if (!districts.length) return null;
    return (
      <section>
        <Title title={own || d.districts} href={`/${lang}/districts`} />
        <ul className="flex flex-wrap gap-2">
          {districts.map((x) => <li key={x.id}><Link href={`/${lang}/district/${x.slug}`} className="inline-block rounded-full border-2 border-ink px-3 py-1 text-sm font-semibold hover:border-red hover:bg-red hover:text-white">{localName(x.names, lang)}</Link></li>)}
          <li><Link href={`/${lang}/districts`} className="inline-block px-3 py-1 text-sm font-bold text-red">{d.allDistricts} →</Link></li>
        </ul>
      </section>
    );
  }
  if (s.section_type === "tip_promo") return (
    <Link href={`/${lang}/tip`} className="block rounded bg-ink p-6 text-white hover:bg-red md:p-8">
      <p className="text-2xl font-black md:text-3xl">/ {own || d.tipTitle}</p><p className="mt-2 max-w-2xl text-white/80">{d.tipIntro}</p>
    </Link>
  );
  if (s.section_type === "newsletter") return (
    <section className="rounded border-2 border-ink p-6 md:flex md:items-center md:justify-between md:gap-8 md:p-8">
      <div><p className="text-2xl font-black">/ {own || d.newsletterTitle}</p><p className="mt-1 text-muted">{d.newsletterIntro}</p></div>
      <div className="mt-4 md:mt-0 md:w-[28rem]"><NewsletterForm lang={lang} d={d} /></div>
    </section>
  );

  const { items, title, href } = await storiesFor(s, ctx);
  if (!items.length) return s.section_type === "lead" ? <EmptyState lang={lang} /> : null;
  return (
    <section>
      {s.section_type !== "lead" && <Title title={title} href={href} />}
      <Items items={items} layout={s.section_type === "lead" ? "feature" : s.layout} ctx={ctx} />
    </section>
  );
}

export async function HomeSections({ lang, sections }: { lang: string; sections: Section[] }) {
  const cats = await getCategories();
  const ctx: Ctx = { lang, cats, used: new Set() };
  // Sequential on purpose: the lead section runs first so later sections can skip its stories.
  const blocks: React.ReactNode[] = [];
  for (const s of sections) blocks.push(<div key={s.id}>{await SectionBlock({ s, ctx })}</div>);
  return <div className="space-y-12">{blocks}</div>;
}
