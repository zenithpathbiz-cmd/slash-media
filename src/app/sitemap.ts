import type { MetadataRoute } from "next";
import { getCategories, getDistricts, getLanguages } from "@/lib/data";
import { publicClient } from "@/lib/supabase/public";
import { SITE_URL } from "@/lib/env";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [langs, cats, districts] = await Promise.all([getLanguages(), getCategories(), getDistricts()]);
  const out: MetadataRoute.Sitemap = [];
  for (const l of langs) {
    out.push({ url: `${SITE_URL}/${l.code}`, changeFrequency: "hourly", priority: 1 });
    cats.forEach((c) => out.push({ url: `${SITE_URL}/${l.code}/category/${c.slug}`, changeFrequency: "hourly", priority: 0.7 }));
    districts.forEach((d) => out.push({ url: `${SITE_URL}/${l.code}/district/${d.slug}`, changeFrequency: "daily", priority: 0.6 }));
  }
  const db = publicClient();
  if (db) {
    const { data } = await db.from("live_articles").select("language_code,slug,updated_at").order("published_at", { ascending: false }).limit(5000);
    (data ?? []).forEach((a) => out.push({ url: `${SITE_URL}/${a.language_code}/news/${encodeURIComponent(a.slug)}`, lastModified: a.updated_at, priority: 0.8 }));
  }
  return out;
}
