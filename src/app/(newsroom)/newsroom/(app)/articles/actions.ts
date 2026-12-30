"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireNewsroom } from "@/lib/auth";
import { slugify } from "@/lib/slug";

export type SaveState = { error?: string; ok?: string } | undefined;


const opt = (max: number) => z.string().trim().max(max).transform((v) => v || null);
const ArticleInput = z.object({
  headline: z.string().trim().min(3, "Headline is too short").max(300),
  subheadline: opt(500), summary: opt(1000), body: z.string().max(200000),
  slug: z.string().trim().max(200), language_code: z.string().min(2),
  article_type: z.string(), category_id: z.string().uuid().or(z.literal("")).transform((v) => v || null),
  location_id: z.string().uuid().or(z.literal("")).transform((v) => v || null),
  byline: opt(160), cover_image_url: opt(1000), cover_caption: opt(500), cover_credit: opt(200),
  source_attribution: opt(1000), seo_title: opt(120), seo_description: opt(320),
  tags: z.string().transform((v) => v.split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20)),
  is_breaking: z.boolean(), is_featured: z.boolean(), is_editors_pick: z.boolean(),
  video_url: z.string().trim().max(500).refine((v) => !v || /^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be)\//.test(v), "Use a YouTube link (https://www.youtube.com/…)").transform((v) => v || null),
  gallery: z.string().transform((v, ctx) => {
    try {
      const arr = JSON.parse(v || "[]") as { url: string; caption?: string; credit?: string }[];
      return arr.filter((g) => typeof g.url === "string" && g.url.startsWith("https://")).slice(0, 40)
        .map((g) => ({ url: g.url, caption: (g.caption ?? "").slice(0, 300) || undefined, credit: (g.credit ?? "").slice(0, 120) || undefined }));
    } catch { ctx.addIssue({ code: "custom", message: "Gallery data is invalid" }); return []; }
  }),
});

function revalidatePublic(lang: string, slug?: string) {
  revalidatePath(`/${lang}`);
  if (slug) revalidatePath(`/${lang}/news/${slug}`);
}

export async function saveArticle(_: SaveState, form: FormData): Promise<SaveState> {
  const { db } = await requireNewsroom();
  const id = String(form.get("id") ?? "");
  const parsed = ArticleInput.safeParse({
    ...Object.fromEntries(["headline", "subheadline", "summary", "body", "slug", "language_code", "article_type", "category_id", "location_id",
      "byline", "cover_image_url", "cover_caption", "cover_credit", "source_attribution", "seo_title", "seo_description", "tags", "video_url", "gallery"]
      .map((k) => [k, String(form.get(k) ?? "")])),
    is_breaking: form.get("is_breaking") === "on", is_featured: form.get("is_featured") === "on", is_editors_pick: form.get("is_editors_pick") === "on",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form" };
  const v = parsed.data;
  const fcVerdict = String(form.get("fc_verdict") ?? "");
  const fact_check = v.article_type === "fact_check" && fcVerdict ? {
    verdict: fcVerdict, claim: String(form.get("fc_claim") ?? "").trim().slice(0, 1000) || undefined,
    claimant: String(form.get("fc_claimant") ?? "").trim().slice(0, 200) || undefined,
    explanation: String(form.get("fc_explanation") ?? "").trim().slice(0, 1000) || undefined,
  } : null;
  const pr = String(form.get("priority") ?? "normal");
  const emb = String(form.get("embargo_until") ?? "");
  const row = {
    ...v, fact_check, slug: slugify(v.slug || v.headline),
    priority: ["normal", "high", "urgent"].includes(pr) ? pr : "normal",
    embargo_until: emb ? new Date(`${emb}:00+05:30`).toISOString() : null,
  };

  if (id) {
    const { data, error } = await db.from("articles").update(row).eq("id", id).select("id,status,language_code,slug").maybeSingle();
    if (error) return { error: friendly(error.message) };
    if (!data) return { error: "This story is locked for your role in its current stage." };
    if (data.status === "published") revalidatePublic(data.language_code, data.slug);
    revalidatePath(`/newsroom/articles/${id}`);
    return { ok: `Saved at ${new Date().toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}` };
  }
  const translationGroup = String(form.get("translation_group") ?? "");
  const { data, error } = await db.from("articles")
    .insert({ ...row, ...(translationGroup ? { translation_group: translationGroup } : {}) }).select("id").single();
  if (error) return { error: friendly(error.message) };
  redirect(`/newsroom/articles/${data.id}?created=1`);
}

export async function changeStatus(form: FormData) {
  const { db } = await requireNewsroom();
  const id = String(form.get("id"));
  const to = String(form.get("to"));
  const note = String(form.get("note") ?? "").trim() || null;
  const when = String(form.get("scheduled_for") ?? "");
  const scheduled = when ? new Date(`${when}:00+05:30`).toISOString() : null;
  const { data, error } = await db.rpc("change_article_status", { p_article: id, p_status: to, p_note: note, p_scheduled_for: scheduled });
  if (error) redirect(`/newsroom/articles/${id}?error=${encodeURIComponent(friendly(error.message))}`);
  const a = data as { language_code: string; slug: string };
  revalidatePublic(a.language_code, a.slug);
  revalidatePath(`/newsroom/articles/${id}`);
  redirect(`/newsroom/articles/${id}?moved=${to}`);
}

export async function restoreVersion(form: FormData) {
  const { db } = await requireNewsroom();
  const id = String(form.get("id"));
  const { data: v } = await db.from("article_versions").select("headline,subheadline,summary,body").eq("id", String(form.get("version"))).single();
  if (!v) redirect(`/newsroom/articles/${id}?error=Version+not+found`);
  const { error } = await db.from("articles").update(v).eq("id", id);
  redirect(`/newsroom/articles/${id}?${error ? `error=${encodeURIComponent(friendly(error.message))}` : "restored=1"}`);
}

export async function createTranslation(form: FormData) {
  const { db } = await requireNewsroom();
  const id = String(form.get("id"));
  const lang = String(form.get("language_code"));
  const { data: src } = await db.from("articles").select("translation_group,slug,category_id,location_id,article_type,cover_image_url,cover_caption,cover_credit,headline,body,summary,source_attribution").eq("id", id).single();
  if (!src) redirect(`/newsroom/articles/${id}?error=Source+not+found`);
  const { data, error } = await db.from("articles").insert({
    translation_group: src.translation_group, language_code: lang, slug: `${src.slug}-${lang}`.slice(0, 200),
    headline: `[${lang}] ${src.headline}`.slice(0, 300), summary: src.summary, source_attribution: src.source_attribution,
    body: `<!-- Source text below: rewrite naturally in ${lang}; do not translate word-for-word. Delete this line. -->\n\n${src.body}`,
    category_id: src.category_id, location_id: src.location_id, article_type: src.article_type,
    cover_image_url: src.cover_image_url, cover_caption: src.cover_caption, cover_credit: src.cover_credit,
  }).select("id").single();
  if (error) redirect(`/newsroom/articles/${id}?error=${encodeURIComponent(friendly(error.message))}`);
  redirect(`/newsroom/articles/${data.id}?created=1`);
}

export async function addCorrection(form: FormData) {
  const { db } = await requireNewsroom();
  const id = String(form.get("id"));
  const note = String(form.get("note") ?? "").trim();
  if (note.length < 5) redirect(`/newsroom/articles/${id}?error=Write+the+correction+note`);
  const { data: a } = await db.from("articles").select("corrections,language_code,slug").eq("id", id).single();
  const corrections = [...((a?.corrections as unknown[]) ?? []), { date: new Date().toISOString().slice(0, 10), note }];
  const { error } = await db.from("articles").update({ corrections }).eq("id", id);
  if (a) revalidatePublic(a.language_code, a.slug);
  redirect(`/newsroom/articles/${id}?${error ? `error=${encodeURIComponent(friendly(error.message))}` : "corrected=1"}`);
}

export async function deleteDraft(form: FormData) {
  const { db } = await requireNewsroom();
  const id = String(form.get("id"));
  const { error } = await db.from("articles").delete().eq("id", id);
  if (error) redirect(`/newsroom/articles/${id}?error=${encodeURIComponent(friendly(error.message))}`);
  redirect("/newsroom/articles");
}

function friendly(msg: string): string {
  if (msg.includes("articles_language_code_slug_key")) return "Another story in this language already uses that URL slug. Change the slug.";
  if (msg.includes("articles_translation_group_language_code_key")) return "A version of this story already exists in that language.";
  if (msg.includes("row-level security")) return "Your role doesn't allow this action on this story.";
  return msg;
}
