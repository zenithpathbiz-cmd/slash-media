import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { daysAgoDate } from "@/lib/time";
import type { TaskContext } from "./agents";

type DB = SupabaseClient;
const pick = (names: unknown, lang: string) => {
  const n = (names ?? {}) as Record<string, string>;
  return n[lang] || n.hi || n.en || Object.values(n)[0] || null;
};

/** One story, read with the user's own session (RLS decides whether they may see it). */
export async function loadArticle(db: DB, id: string): Promise<TaskContext["article"] | null> {
  const { data: a } = await db.from("articles")
    .select("id,headline,subheadline,summary,body,language_code,article_type,tags,byline,source_attribution,category:categories(names),place:geographic_locations(names)")
    .eq("id", id).maybeSingle();
  if (!a) return null;
  // Confidential sources never leave the database; contact details are never sent.
  const { data: src } = await db.from("article_sources").select("name,source_type,description").eq("article_id", id).eq("is_confidential", false).limit(30);
  const row = a as unknown as Record<string, unknown> & { category: { names: unknown } | null; place: { names: unknown } | null };
  return {
    headline: String(row.headline), subheadline: (row.subheadline as string) ?? null, summary: (row.summary as string) ?? null,
    body: String(row.body ?? ""), language_code: String(row.language_code), article_type: String(row.article_type),
    tags: (row.tags as string[]) ?? [], byline: (row.byline as string) ?? null, source_attribution: (row.source_attribution as string) ?? null,
    category: pick(row.category?.names, String(row.language_code)), place: pick(row.place?.names, "en"),
    sources: (src ?? []) as { name: string; source_type: string; description: string | null }[],
  };
}

// ---------------------------------------------------------------------------------------------
// Trend & source monitor: public news feeds + our own recent headlines
// ---------------------------------------------------------------------------------------------
const decode = (t: string) => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&amp;/g, "&").replace(/&quot;/g, '"')
  .replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/<[^>]+>/g, "").trim();
const tag = (xml: string, name: string) => decode(xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`))?.[1] ?? "");

async function feed(query: string, hl: "hi" | "en") {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query} when:2d`)}&hl=${hl === "hi" ? "hi&gl=IN&ceid=IN:hi" : "en-IN&gl=IN&ceid=IN:en"}`;
  try {
    const res = await fetch(url, { headers: { "user-agent": "SLASH-Newsroom/1.0" }, signal: AbortSignal.timeout(8000), cache: "no-store" });
    if (!res.ok) return [];
    const xml = await res.text();
    return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 20).map(([, it]) => ({
      title: tag(it, "title"), source: tag(it, "source"), published: tag(it, "pubDate"), link: tag(it, "link"),
    }));
  } catch {
    return [];
  }
}

export async function loadTrends(db: DB, topic: string) {
  const q = `${topic.slice(0, 120)} Bihar`;
  const terms = topic.replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length > 1).slice(0, 4);
  const [hi, en, { data: ours }] = await Promise.all([
    feed(q, "hi"), feed(q, "en"),
    db.from("articles").select("headline,language_code,status,updated_at").gte("updated_at", new Date(Date.now() - 3 * 864e5).toISOString())
      .textSearch("search", terms.join(" | ") || "bihar", { config: "simple" }).limit(20),
  ]);
  const seen = new Set<string>();
  const items = [...hi, ...en].filter((i) => i.title && !seen.has(i.title) && seen.add(i.title));
  return { news_items: items.slice(0, 35), our_recent_stories: ours ?? [], feed_note: items.length ? undefined : "News feeds returned nothing; base ideas only on our own stories and say so." };
}

// ---------------------------------------------------------------------------------------------
// Growth: analytics numbers for the readership & ads report
// ---------------------------------------------------------------------------------------------
export async function loadPerformance(db: DB, days: number) {
  const since = daysAgoDate(days);
  const [{ data: daily }, { data: districts }, { data: published }] = await Promise.all([
    db.from("article_views_daily").select("day,views,article:articles(id,headline,language_code,location_id,article_type,category_id)").gte("day", since).limit(20000),
    db.from("geographic_locations").select("id,names").eq("level", "district"),
    db.from("articles").select("id,language_code,location_id").eq("status", "published").gte("published_at", since).limit(5000),
  ]);
  type Row = { day: string; views: number; article: { id: string; headline: string; language_code: string; location_id: string | null; article_type: string } | null };
  const rows = (daily ?? []) as unknown as Row[];
  const dname = (id: string | null) => (id && pick((districts ?? []).find((d) => d.id === id)?.names, "en")) || "No district";
  const sum = <T,>(list: T[], key: (r: T) => string, val: (r: T) => number) => {
    const m = new Map<string, number>();
    list.forEach((r) => m.set(key(r), (m.get(key(r)) ?? 0) + val(r)));
    return Object.fromEntries([...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25));
  };
  const top = new Map<string, { headline: string; edition: string; district: string; type: string; views: number }>();
  rows.forEach((r) => {
    if (!r.article) return;
    const t = top.get(r.article.id) ?? { headline: r.article.headline, edition: r.article.language_code, district: dname(r.article.location_id), type: r.article.article_type, views: 0 };
    t.views += r.views; top.set(r.article.id, t);
  });
  const pub = published ?? [];
  return {
    period_days: days,
    total_views: rows.reduce((n, r) => n + r.views, 0),
    views_by_day: sum(rows, (r) => r.day, (r) => r.views),
    views_by_edition: sum(rows, (r) => r.article?.language_code ?? "?", (r) => r.views),
    views_by_district: sum(rows, (r) => dname(r.article?.location_id ?? null), (r) => r.views),
    views_by_story_type: sum(rows, (r) => r.article?.article_type ?? "?", (r) => r.views),
    top_stories: [...top.values()].sort((a, b) => b.views - a.views).slice(0, 15),
    stories_published: pub.length,
    stories_by_edition: sum(pub, (p) => p.language_code, () => 1),
    stories_by_district: sum(pub, (p) => dname(p.location_id), () => 1),
    districts_with_no_story: (districts ?? []).filter((d) => !pub.some((p) => p.location_id === d.id)).map((d) => pick(d.names, "en")).slice(0, 40),
  };
}
