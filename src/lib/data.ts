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
  byline: string | null; view_count: number;
};
export type Article = ArticleCard & {
  translation_group: string; subheadline: string | null; body: string; cover_caption: string | null;
  cover_credit: string | null; source_attribution: string | null; tags: string[]; seo_title: string | null;
  seo_description: string | null; updated_at: string; first_published_at: string | null;
  corrections: { date: string; note: string }[];
};

const CARD = "id,language_code,slug,headline,summary,cover_image_url,article_type,is_breaking,is_featured,is_sponsored,published_at,category_id,location_id,byline,view_count";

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

type ListOpts = { lang: string; limit?: number; offset?: number; categoryId?: string; locationId?: string; breaking?: boolean; featured?: boolean; excludeIds?: string[] };

export async function listArticles(o: ListOpts): Promise<ArticleCard[]> {
  const db = publicClient();
  if (!db) return [];
  let q = db.from("live_articles").select(CARD).eq("language_code", o.lang).order("published_at", { ascending: false });
  if (o.categoryId) q = q.eq("category_id", o.categoryId);
  if (o.locationId) q = q.eq("location_id", o.locationId);
  if (o.breaking) q = q.eq("is_breaking", true);
  if (o.featured) q = q.eq("is_featured", true);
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
