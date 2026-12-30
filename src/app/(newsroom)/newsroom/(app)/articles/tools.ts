"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireNewsroom } from "@/lib/auth";

export async function findSimilar(headline: string, excludeId?: string) {
  const { db } = await requireNewsroom();
  const { data } = await db.rpc("similar_articles", { p_headline: headline.slice(0, 300), p_exclude: excludeId ?? null, p_limit: 5 });
  return (data ?? []) as { id: string; headline: string; language_code: string; status: string; score: number }[];
}

export async function suggestLinks(query: string, lang: string) {
  const { db } = await requireNewsroom();
  const { data } = await db.rpc("search_articles_filtered", { p_query: query.slice(0, 200), p_language: lang, p_limit: 8 });
  return ((data ?? []) as { id: string; slug: string; headline: string; language_code: string }[]).map((r) => ({ id: r.id, slug: r.slug, headline: r.headline, path: `/${r.language_code}/news/${r.slug}` }));
}

export async function createPoll(question: string, options: string[]) {
  const { db } = await requireNewsroom("articles.create");
  const opts = options.map((o) => o.trim()).filter(Boolean).slice(0, 6);
  if (question.trim().length < 3 || opts.length < 2) return { error: "A poll needs a question and at least two options." };
  const { data, error } = await db.from("polls").insert({ question: question.trim().slice(0, 300), options: opts }).select("id").single();
  return error ? { error: error.message } : { id: data.id as string };
}

export async function listMedia(q: string) {
  const { db } = await requireNewsroom();
  let query = db.from("media_assets").select("id,url,title,caption,credit,alt,kind").eq("kind", "image").order("created_at", { ascending: false }).limit(48);
  if (q.trim()) query = query.or(`title.ilike.%${q.replace(/[%_,()]/g, "")}%,caption.ilike.%${q.replace(/[%_,()]/g, "")}%,credit.ilike.%${q.replace(/[%_,()]/g, "")}%`);
  const { data } = await query;
  return data ?? [];
}

export async function addComment(form: FormData) {
  const { db } = await requireNewsroom();
  const id = String(form.get("article_id"));
  const body = String(form.get("body") ?? "").trim();
  if (body) await db.from("editorial_comments").insert({ article_id: id, body: body.slice(0, 4000) });
  revalidatePath(`/newsroom/articles/${id}`);
}

export async function resolveComment(form: FormData) {
  const { db } = await requireNewsroom();
  await db.from("editorial_comments").update({ is_resolved: true }).eq("id", String(form.get("id")));
  revalidatePath(`/newsroom/articles/${String(form.get("article_id"))}`);
}

export async function addSource(form: FormData) {
  const { db } = await requireNewsroom();
  const id = String(form.get("article_id"));
  const url = String(form.get("url") ?? "").trim();
  const { error } = await db.from("article_sources").insert({
    article_id: id, name: String(form.get("name")).trim().slice(0, 200), source_type: String(form.get("source_type") ?? "person"),
    description: String(form.get("description") ?? "").trim().slice(0, 1000) || null, url: /^https?:\/\//.test(url) ? url : null,
    contact: String(form.get("contact") ?? "").trim().slice(0, 200) || null, is_confidential: form.get("is_confidential") === "on",
  });
  revalidatePath(`/newsroom/articles/${id}`);
  if (error) redirect(`/newsroom/articles/${id}?error=${encodeURIComponent(error.message)}`);
}

export async function removeSource(form: FormData) {
  const { db } = await requireNewsroom();
  await db.from("article_sources").delete().eq("id", String(form.get("id")));
  revalidatePath(`/newsroom/articles/${String(form.get("article_id"))}`);
}

export async function retractArticle(form: FormData) {
  const { db } = await requireNewsroom("articles.publish");
  const id = String(form.get("id"));
  const note = String(form.get("note") ?? "").trim();
  const { data, error } = await db.from("articles").update({ is_retracted: true, retraction_note: note }).eq("id", id).select("language_code,slug").single();
  if (data) { revalidatePath(`/${data.language_code}/news/${data.slug}`); revalidatePath(`/${data.language_code}`); }
  redirect(`/newsroom/articles/${id}?${error ? `error=${encodeURIComponent(error.message)}` : "moved=retracted"}`);
}

/** Apply one workflow move to many stories; each one is checked by the database on its own. */
export async function bulkAction(form: FormData) {
  const { db } = await requireNewsroom();
  const ids = form.getAll("ids").map(String).slice(0, 100);
  const to = String(form.get("to") ?? "");
  if (!ids.length || !to) redirect("/newsroom/articles?error=Select+stories+and+an+action");
  let ok = 0; const failed: string[] = [];
  for (const id of ids) {
    const { error } = await db.rpc("change_article_status", { p_article: id, p_status: to, p_note: "Bulk action" });
    if (error) failed.push(error.message); else ok++;
  }
  revalidatePath("/newsroom/articles");
  redirect(`/newsroom/articles?bulk=${ok}${failed.length ? `&error=${encodeURIComponent(`${failed.length} could not be moved: ${failed[0]}`)}` : ""}`);
}
