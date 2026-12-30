import { articlePath, listArticles } from "@/lib/data";
import { SITE_URL } from "@/lib/env";

export const revalidate = 300;

const esc = (s: string) => s.replace(/[<>&'"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "'": "&apos;", '"': "&quot;" })[c]!);

export async function GET(_: Request, { params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const items = await listArticles({ lang, limit: 50 });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel>
<title>SLASH — ${esc(lang)}</title><link>${SITE_URL}/${lang}</link><description>SLASH Media Network</description><language>${esc(lang)}</language>
<atom:link href="${SITE_URL}/${lang}/rss.xml" rel="self" type="application/rss+xml"/>
${items.map((a) => `<item><title>${esc(a.headline)}</title><link>${SITE_URL}${articlePath(a)}</link><guid isPermaLink="false">${a.id}</guid><pubDate>${new Date(a.published_at).toUTCString()}</pubDate>${a.summary ? `<description>${esc(a.summary)}</description>` : ""}</item>`).join("\n")}
</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
