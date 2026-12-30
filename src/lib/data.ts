import "server-only";
import { cache } from "react";
import { publicClient } from "./supabase/public";
import { DEFAULT_LANGUAGES, type Lang } from "./i18n";

export type Category = { id: string; slug: string; names: Record<string, string>; sort_order: number };
export type Location = { id: string; slug: string; level: string; names: Record<string, string>; parent_id: string | null; sort_order: number };
export type ArticleCard = {
  id: string; language_code: string; slug: string; headline: string; summary: string | null;
  cover_image_url: string | null; article_type: string; is_breaking: boolean; is_featured: boolean;
  is_sponsored: boolean; published_at: string; category_id: string | null; location_id: string | null;
  byline: string | null; view_count: number; is_editors_pick?: boolean; author_id?: string;
};
export type Article = ArticleCard & {
  translation_group: string; subheadline: string | null; body: string; cover_caption: string | null;
  cover_credit: string | null; source_attribution: string | null; tags: string[]; seo_title: string | null;
  seo_description: string | null; updated_at: string; first_published_at: string | null;
  corrections: { date: string; note: string }[];
  video_url: string | null; gallery: { url: string; caption?: string; credit?: string }[];
  fact_check: { claim?: string; claimant?: string; verdict: string; explanation?: string } | null;
  is_retracted?: boolean; retraction_note?: string | null; is_ai_generated?: boolean;
};

const CARD = "id,language_code,slug,headline,summary,cover_image_url,article_type,is_breaking,is_featured,is_sponsored,published_at,category_id,location_id,byline,view_count,is_editors_pick,author_id";

export const getLanguages = cache(async (): Promise<Lang[]> => {
  const db = publicClient();
  if (!db) return DEFAULT_LANGUAGES;
  const { data, error } = await db.from("languages").select("code,name,native_name,hreflang,dir,script").eq("is_active", true).order("sort_order");
  if (error || !data?.length) return DEFAULT_LANGUAGES;
  return data as Lang[];
});

export const getCategories = cache(async (): Promise<Category[]> => {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db.from("categories").select("id,slug,names,sort_order").eq("is_active", true).order("sort_order");
  return (data ?? []) as Category[];
});

export const getDistricts = cache(async (): Promise<Location[]> => {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db.from("geographic_locations").select("id,slug,level,names,parent_id,sort_order")
    .eq("level", "district").eq("is_active", true).order("sort_order");
  return (data ?? []) as Location[];
});

type ListOpts = { lang: string; limit?: number; offset?: number; categoryId?: string; categoryIds?: string[]; locationId?: string; breaking?: boolean; featured?: boolean; editorsPick?: boolean; types?: string[]; tag?: string; tagsAny?: string[]; authorId?: string; day?: string; excludeIds?: string[] };

export async function listArticles(o: ListOpts): Promise<ArticleCard[]> {
  const db = publicClient();
  if (!db) return [];
  let q = db.from("live_articles").select(CARD).eq("language_code", o.lang).order("published_at", { ascending: false });
  if (o.categoryId) q = q.eq("category_id", o.categoryId);
  if (o.locationId) q = q.eq("location_id", o.locationId);
  if (o.breaking) q = q.eq("is_breaking", true);
  if (o.featured) q = q.eq("is_featured", true);
  if (o.editorsPick) q = q.eq("is_editors_pick", true);
  if (o.types?.length) q = q.in("article_type", o.types);
  if (o.categoryIds?.length) q = q.in("category_id", o.categoryIds);
  if (o.tag) q = q.contains("tags", [o.tag]);
  if (o.tagsAny?.length) q = q.overlaps("tags", o.tagsAny);
  if (o.authorId) q = q.eq("author_id", o.authorId);
  if (o.day) { const start = new Date(`${o.day}T00:00:00+05:30`); q = q.gte("published_at", start.toISOString()).lt("published_at", new Date(start.getTime() + 864e5).toISOString()); }
  if (o.breaking) q = q.gte("published_at", new Date(Date.now() - 24 * 3600_000).toISOString());
  if (o.excludeIds?.length) q = q.not("id", "in", `(${o.excludeIds.join(",")})`);
  const from = o.offset ?? 0;
  const { data } = await q.range(from, from + (o.limit ?? 20) - 1);
  return (data ?? []) as ArticleCard[];
}

export async function mostRead(lang: string, limit = 5): Promise<ArticleCard[]> {
  const db = publicClient();
  if (!db) return [];
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const { data } = await db.from("live_articles").select(CARD).eq("language_code", lang).gte("published_at", since)
    .order("view_count", { ascending: false }).limit(limit);
  return (data ?? []) as ArticleCard[];
}

export const getArticle = cache(async (lang: string, slug: string): Promise<Article | null> => {
  const db = publicClient();
  if (!db) return null;
  const { data } = await db.from("live_articles").select("*").eq("language_code", lang).eq("slug", decodeURIComponent(slug)).maybeSingle();
  return (data as Article) ?? null;
});

export async function getTranslations(group: string): Promise<{ language_code: string; slug: string; headline: string }[]> {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db.from("live_articles").select("language_code,slug,headline").eq("translation_group", group);
  return data ?? [];
}

export async function searchArticles(query: string, lang: string | null) {
  const db = publicClient();
  if (!db || query.trim().length < 2) return [];
  const { data } = await db.rpc("search_articles", { p_query: query, p_language: lang, p_limit: 40 });
  return (data ?? []) as { id: string; language_code: string; slug: string; headline: string; summary: string | null; cover_image_url: string | null; published_at: string }[];
}

export async function getSetting<T>(key: string): Promise<T | null> {
  const db = publicClient();
  if (!db) return null;
  const { data } = await db.from("site_settings").select("value").eq("key", key).maybeSingle();
  return (data?.value as T) ?? null;
}

export function articlePath(a: { language_code: string; slug: string }) {
  return `/${a.language_code}/news/${a.slug}`;
}

export type Section = {
  id: string; language_code: string | null; position: number; section_type: string; title: Record<string, string>;
  filter_value: string | null; layout: "grid" | "list" | "strip" | "feature"; item_limit: number; is_active: boolean;
};
export type Vertical = { slug: string; names: Record<string, string>; description: Record<string, string>; article_types: string[]; tags: string[]; category_slugs: string[] };

/** Homepage sections for an edition: edition-specific rows override the shared (null) set when any exist. */
export async function getSections(lang: string): Promise<Section[]> {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db.from("homepage_sections").select("*").eq("is_active", true).or(`language_code.is.null,language_code.eq.${lang}`).order("position");
  const rows = (data ?? []) as Section[];
  const own = rows.filter((r) => r.language_code === lang);
  return own.length ? own : rows.filter((r) => r.language_code === null);
}

export const getVerticals = cache(async (): Promise<Vertical[]> => {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db.from("verticals").select("slug,names,description,article_types,tags,category_slugs").eq("is_active", true).order("sort_order");
  return (data ?? []) as Vertical[];
});

export async function listForVertical(v: Vertical, lang: string, limit = 36): Promise<ArticleCard[]> {
  const cats = (await getCategories()).filter((c) => v.category_slugs.includes(c.slug)).map((c) => c.id);
  const db = publicClient();
  if (!db) return [];
  const ors: string[] = [];
  if (v.article_types.length) ors.push(`article_type.in.(${v.article_types.join(",")})`);
  if (cats.length) ors.push(`category_id.in.(${cats.join(",")})`);
  if (v.tags.length) ors.push(`tags.ov.{${v.tags.join(",")}}`);
  let q = db.from("live_articles").select(CARD).eq("language_code", lang).order("published_at", { ascending: false }).limit(limit);
  if (ors.length) q = q.or(ors.join(","));
  const { data } = await q;
  return (data ?? []) as ArticleCard[];
}

export async function trendingTopics(lang: string, limit = 10): Promise<{ tag: string; score: number }[]> {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db.rpc("trending_topics", { p_language: lang, p_limit: limit });
  return (data ?? []) as { tag: string; score: number }[];
}

export async function articlesInLocation(locationId: string, lang: string, limit = 36): Promise<ArticleCard[]> {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db.rpc("articles_in_location", { p_location: locationId, p_language: lang, p_limit: limit });
  return (data ?? []) as ArticleCard[];
}

export const getAllLocations = cache(async (): Promise<Location[]> => {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db.from("geographic_locations").select("id,slug,level,names,parent_id,sort_order").eq("is_active", true).order("sort_order").limit(5000);
  return (data ?? []) as Location[];
});

export type AuthorCard = { id: string; slug: string; name: string; bio: string | null; avatar_url: string | null; role_name: string };
export async function authorCard(by: { id?: string; slug?: string }): Promise<AuthorCard | null> {
  const db = publicClient();
  if (!db) return null;
  const { data } = await db.rpc("author_card", { p_id: by.id ?? null, p_slug: by.slug ?? null });
  return ((data as AuthorCard[] | null) ?? [])[0] ?? null;
}

export async function resolveRedirect(path: string): Promise<{ to_path: string; status_code: number } | null> {
  const db = publicClient();
  if (!db) return null;
  const { data } = await db.rpc("resolve_redirect", { p_path: path });
  return ((data as { to_path: string; status_code: number }[] | null) ?? [])[0] ?? null;
}

export async function searchFiltered(f: { q: string; lang: string | null; categoryId?: string; locationId?: string; from?: string; to?: string }) {
  const db = publicClient();
  if (!db) return [];
  const { data } = await db.rpc("search_articles_filtered", {
    p_query: f.q, p_language: f.lang, p_category: f.categoryId || null, p_location: f.locationId || null,
    p_from: f.from || null, p_to: f.to || null, p_limit: 50,
  });
  return (data ?? []) as { id: string; language_code: string; slug: string; headline: string; summary: string | null; cover_image_url: string | null; published_at: string }[];
}
