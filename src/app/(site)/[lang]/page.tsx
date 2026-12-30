import Link from "next/link";
import { BreakingTicker } from "@/components/site/BreakingTicker";
import { EmptyState, GridCard, LeadCard, ListCard } from "@/components/site/ArticleCard";
import { getCategories, getDistricts, listArticles, mostRead } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";
import { localName, t } from "@/lib/i18n";

export const revalidate = 60;

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const d = t(lang);
  const [cats, districts, breaking, featured, latest, popular] = await Promise.all([
    getCategories(), getDistricts(), listArticles({ lang, breaking: true, limit: 8 }),
    listArticles({ lang, featured: true, limit: 3 }), listArticles({ lang, limit: 24 }), mostRead(lang, 5),
  ]);
  const lead = featured[0] ?? latest[0];
  const seconds = (featured.length > 1 ? featured.slice(1) : latest.filter((a) => a.id !== lead?.id).slice(0, 2));
  const used = new Set([lead?.id, ...seconds.map((a) => a.id)]);
  const rest = latest.filter((a) => !used.has(a.id));
  const sections = cats.slice(0, 6);
  const sectionData = await Promise.all(sections.map((c) => listArticles({ lang, categoryId: c.id, limit: 4 })));

  return (
    <div className="space-y-12">
      {!isSupabaseConfigured && (
        <p className="rounded border-2 border-red bg-red/5 p-4 text-sm">Setup pending: connect Supabase (see README) to load live news.</p>
      )}
      <div className="-mx-4 -mt-6"><BreakingTicker items={breaking} lang={lang} /></div>

      {!lead ? <EmptyState lang={lang} /> : (
        <section className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-7"><LeadCard a={lead} cats={cats} lang={lang} /></div>
          <div className="space-y-6 lg:col-span-5">
            {seconds.map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}
          </div>
        </section>
      )}

      <section className="grid gap-10 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <h2 className="slash-title mb-5">{d.latest}</h2>
          {rest.length ? (
            <div className="grid gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
              {rest.slice(0, 12).map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}
            </div>
          ) : <EmptyState lang={lang} />}
        </div>
        <aside className="space-y-10 lg:col-span-4">
          {popular.length > 0 && (
            <div><h2 className="slash-title mb-3">{d.topNews}</h2>{popular.map((a, i) => <ListCard key={a.id} a={a} lang={lang} index={i} />)}</div>
          )}
          {districts.length > 0 && (
            <div>
              <h2 className="slash-title mb-3">{d.districts}</h2>
              <ul className="flex flex-wrap gap-2">
                {districts.slice(0, 14).map((x) => (
                  <li key={x.id}><Link href={`/${lang}/district/${x.slug}`} className="inline-block rounded-full border-2 border-ink px-3 py-1 text-sm font-semibold hover:border-red hover:bg-red hover:text-white">{localName(x.names, lang)}</Link></li>
                ))}
                <li><Link href={`/${lang}/districts`} className="inline-block px-3 py-1 text-sm font-bold text-red">{d.allDistricts} →</Link></li>
              </ul>
            </div>
          )}
          <Link href={`/${lang}/tip`} className="block rounded bg-ink p-6 text-white hover:bg-red">
            <p className="text-2xl font-black">/ {d.tipTitle}</p><p className="mt-2 text-sm text-white/80">{d.tipIntro}</p>
          </Link>
        </aside>
      </section>

      {sections.map((c, i) => sectionData[i].length > 0 && (
        <section key={c.id}>
          <h2 className="slash-title mb-5"><Link href={`/${lang}/category/${c.slug}`} className="hover:text-red">{localName(c.names, lang)}</Link></h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">{sectionData[i].map((a) => <GridCard key={a.id} a={a} cats={cats} lang={lang} />)}</div>
        </section>
      ))}
    </div>
  );
}
