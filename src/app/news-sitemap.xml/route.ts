import { publicClient } from "@/lib/supabase/public";
import { SITE_URL } from "@/lib/env";
import { getLanguages } from "@/lib/data";

export const revalidate = 300;
const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

/** Google News sitemap: articles from the last 48 hours. */
export async function GET() {
  const db = publicClient();
  const langs = await getLanguages();
  const since = new Date(Date.now() - 48 * 3600_000).toISOString();
  const { data } = db ? await db.from("live_articles").select("language_code,slug,headline,published_at").gte("published_at", since).order("published_at", { ascending: false }).limit(1000) : { data: [] };
  const hl = (c: string) => langs.find((l) => l.code === c)?.hreflang ?? c;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">
${(data ?? []).map((a) => `<url><loc>${SITE_URL}/${a.language_code}/news/${encodeURIComponent(a.slug)}</loc><news:news><news:publication><news:name>SLASH</news:name><news:language>${hl(a.language_code)}</news:language></news:publication><news:publication_date>${a.published_at}</news:publication_date><news:title>${esc(a.headline)}</news:title></news:news></url>`).join("\n")}
</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8" } });
}
