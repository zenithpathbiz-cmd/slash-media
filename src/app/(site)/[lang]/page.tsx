import { BreakingTicker } from "@/components/site/BreakingTicker";
import { HomeSections } from "@/components/site/Sections";
import { AdSlot } from "@/components/site/AdSlot";
import { getSections, listArticles } from "@/lib/data";
import { isSupabaseConfigured } from "@/lib/env";

export const revalidate = 60;

export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const [breaking, sections] = await Promise.all([listArticles({ lang, breaking: true, limit: 8 }), getSections(lang)]);
  return (
    <div className="space-y-12">
      {!isSupabaseConfigured && <p className="rounded border-2 border-red bg-red/5 p-4 text-sm">Setup pending: connect Supabase (see README) to load live news.</p>}
      <div className="-mx-4 -mt-6"><BreakingTicker items={breaking} lang={lang} /></div>
      <AdSlot slot="homepage_banner" lang={lang} />
      <HomeSections lang={lang} sections={sections} />
      <AdSlot slot="native" lang={lang} className="mx-auto max-w-xl" />
    </div>
  );
}
