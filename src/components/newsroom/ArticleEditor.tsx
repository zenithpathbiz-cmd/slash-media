"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { saveArticle } from "@/app/(newsroom)/newsroom/(app)/articles/actions";
import { createPoll, findSimilar, listMedia, suggestLinks } from "@/app/(newsroom)/newsroom/(app)/articles/tools";
import { StoryBody } from "@/components/site/StoryBody";
import { browserClient } from "@/lib/supabase/browser";
import { slugify } from "@/lib/slug";
import { ARTICLE_TYPES } from "@/lib/roles";

type Opt = { value: string; label: string };
export type EditorArticle = {
  id?: string; translation_group?: string; headline: string; subheadline: string | null; summary: string | null; body: string;
  slug: string; language_code: string; article_type: string; category_id: string | null; location_id: string | null;
  byline: string | null; cover_image_url: string | null; cover_caption: string | null; cover_credit: string | null;
  source_attribution: string | null; seo_title: string | null; seo_description: string | null; tags: string[];
  is_breaking: boolean; is_featured: boolean; is_editors_pick?: boolean; video_url?: string | null;
  gallery?: { url: string; caption?: string; credit?: string }[];
  fact_check?: { claim?: string; claimant?: string; verdict: string; explanation?: string } | null;
  priority?: string; embargo_until?: string | null;
};
type Media = { id: string; url: string; title: string | null; caption: string | null; credit: string | null; alt: string | null };

async function sha256(file: File) {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
const TOOLS = ["Table", "Quote", "Image", "YouTube", "Video file", "Audio", "Social post", "Timeline", "Poll", "Related story", "Source", "Ad slot"] as const;
const toLocal = (iso?: string | null) => iso ? new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 16) : "";
type Place = { value: string; label: string; districtId: string | null };

export function ArticleEditor({ article, languages, categories, districts, places = [], canFeature, readOnly, uid }: {
  article: EditorArticle; languages: Opt[]; categories: Opt[]; districts: Opt[]; places?: Place[]; canFeature: boolean; readOnly: boolean; uid: string;
}) {
  const initialPlace = places.find((p) => p.value === article.location_id);
  const [district, setDistrict] = useState(initialPlace?.districtId ?? article.location_id ?? "");
  const [place, setPlace] = useState(initialPlace?.value ?? "");
  const [articleType, setArticleType] = useState(article.article_type);
  const [gallery, setGallery] = useState(article.gallery ?? []);
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const [similar, setSimilar] = useState<{ id: string; headline: string; status: string }[]>([]);
  const [links, setLinks] = useState<{ id: string; slug: string; headline: string; path: string }[] | null>(null);
  const [picker, setPicker] = useState<null | "cover" | "body">(null);
  const [media, setMedia] = useState<Media[]>([]);
  const [width, setWidth] = useState<"desktop" | "mobile">("desktop");
  const insert = (text: string) => {
    const el = bodyRef.current;
    const at = el ? el.selectionStart : body.length;
    const block = `\n\n${text}\n\n`;
    setBody((b) => b.slice(0, at) + block + b.slice(at));
    setDirty(true);
    setPreview(false);
  };
  async function openPicker(target: "cover" | "body") { setPicker(target); setMedia(await listMedia("")); }
  async function runTool(tool: (typeof TOOLS)[number]) {
    switch (tool) {
      case "Table": return insert("| Column | Column |\n|---|---|\n| Value | Value |");
      case "Quote": { const q = prompt("Quote text"); if (q) insert(`{{quote ${q} | ${prompt("Who said it?") ?? ""}}}`); return; }
      case "Image": return openPicker("body");
      case "YouTube": { const u = prompt("YouTube link (https://…)"); if (u) insert(`{{youtube ${u}}}`); return; }
      case "Video file": { const u = prompt("Video file link (https://….mp4) — upload it from 📱 File from field or the media library"); if (u) insert(`{{video ${u}}}`); return; }
      case "Audio": { const u = prompt("Audio file link (https://….mp3)"); if (u) insert(`{{audio ${u}}}`); return; }
      case "Social post": { const u = prompt("Link to the X / Instagram / Facebook post"); if (u) insert(`{{embed ${u}}}`); return; }
      case "Timeline": return insert("{{timeline}}\n2026-01-01 | First event\n2026-02-01 | Next event\n{{/timeline}}");
      case "Poll": {
        const q = prompt("Poll question"); if (!q) return;
        const r = await createPoll(q, (prompt("Options, separated by commas (2–6)") ?? "").split(","));
        if ("id" in r) insert(`{{poll ${r.id}}}`); else alert(r.error);
        return;
      }
      case "Related story": return setLinks(await suggestLinks(headline, article.language_code));
      case "Source": { const n = prompt("Source / document name"); if (n) insert(`{{source ${n} | ${prompt("Link (optional, https://…)") ?? ""}}}`); return; }
      case "Ad slot": return insert("{{ad}}");
    }
  }
  const draftKey = `slash_draft_${article.id ?? "new"}`;
  const [dirty, setDirty] = useState(false);
  const [state, action, pending] = useActionState(async (prev: Awaited<ReturnType<typeof saveArticle>>, fd: FormData) => {
    const result = await saveArticle(prev, fd);
    if (result?.ok) { try { localStorage.removeItem(draftKey); } catch {} setDirty(false); }
    return result;
  }, undefined);
  const [headline, setHeadline] = useState(article.headline);
  const [slug, setSlug] = useState(article.slug);
  const [slugTouched, setSlugTouched] = useState(!!article.id);
  const [body, setBody] = useState(article.body);
  const [cover, setCover] = useState(article.cover_image_url ?? "");
  const [seoTitle, setSeoTitle] = useState(article.seo_title ?? "");
  const [seoDesc, setSeoDesc] = useState(article.seo_description ?? "");
  const [summary, setSummary] = useState(article.summary ?? "");
  const [preview, setPreview] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const restored = useRef(false);

  // Local draft recovery (protects against lost connections in the field)
  useEffect(() => {
    if (restored.current || readOnly) return;
    restored.current = true;
    const id = setTimeout(() => {
      try {
        const saved = JSON.parse(localStorage.getItem(draftKey) ?? "null");
        if (saved && saved.body !== article.body && confirm("Restore unsaved changes from this device?")) {
          setHeadline(saved.headline); setBody(saved.body); setSummary(saved.summary ?? ""); setDirty(true);
        }
      } catch {}
    }, 0);
    return () => clearTimeout(id);
  }, [draftKey, article.body, readOnly]);
  useEffect(() => {
    if (!dirty) return;
    const t = setTimeout(() => { try { localStorage.setItem(draftKey, JSON.stringify({ headline, body, summary })); } catch {} }, 800);
    return () => clearTimeout(t);
  }, [headline, body, summary, dirty, draftKey]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    window.addEventListener("beforeunload", warn); return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function upload(file: File) {
    setUploading(true); setUploadError(null);
    const db = browserClient();
    const hash = await sha256(file);
    // Reuse an identical file already in the media library
    const { data: dupe } = await db.from("media_assets").select("url").eq("sha256", hash).limit(1).maybeSingle();
    if (dupe) { setUploading(false); return dupe.url as string; }
    const path = `${uid}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
    const { error } = await db.storage.from("media").upload(path, file, { cacheControl: "31536000", upsert: false });
    if (error) { setUploading(false); setUploadError(error.message); return null; }
    const url = db.storage.from("media").getPublicUrl(path).data.publicUrl;
    await db.from("media_assets").insert({ storage_path: path, url, kind: "image", mime: file.type, size_bytes: file.size, sha256: hash, title: file.name.slice(0, 200), uploaded_by: uid });
    setUploading(false);
    return url;
  }

  const words = body.trim() ? body.trim().split(/\s+/).length : 0;
  const lang = languages.find((l) => l.value === article.language_code);
  const isRtl = article.language_code === "ur";
  const f = "mt-1 w-full rounded border-2 border-gray-200 bg-white px-3 py-2 outline-none focus:border-red disabled:bg-gray-50";
  const checks: [boolean, string][] = [
    [headline.length >= 20 && headline.length <= 110, "Headline 20–110 characters"],
    [summary.length >= 50, "Summary written"],
    [!!cover, "Cover image added"],
    [words >= 150, "At least 150 words"],
    [!!seoDesc || summary.length >= 50, "Search description"],
  ];

  return (
    <form action={action} onChange={() => setDirty(true)} className="grid gap-6 xl:grid-cols-[1fr_320px]">
      {article.id && <input type="hidden" name="id" value={article.id} />}
      {article.translation_group && !article.id && <input type="hidden" name="translation_group" value={article.translation_group} />}
      <fieldset disabled={readOnly} className="min-w-0 space-y-4 rounded-lg bg-white p-5 shadow-sm" dir={isRtl ? "rtl" : "ltr"}>
        <label className="block text-sm font-bold">Headline
          <textarea name="headline" required rows={2} value={headline} onBlur={async () => setSimilar(headline.length >= 8 ? await findSimilar(headline, article.id) : [])} onChange={(e) => { setHeadline(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }}
            className={`${f} text-2xl font-extrabold`} />
          <span className="text-xs font-normal text-gray-500">{headline.length}/300</span>
        </label>
        {similar.length > 0 && (
          <div role="status" className="rounded border-2 border-amber-400 bg-amber-50 p-3 text-sm">
            <p className="font-bold">Possible duplicate: similar stories from the last 30 days</p>
            <ul className="mt-1 list-disc ps-5">{similar.map((x) => <li key={x.id}><a href={`/newsroom/articles/${x.id}`} target="_blank" className="underline">{x.headline}</a> <span className="text-xs text-gray-500">({x.status})</span></li>)}</ul>
          </div>
        )}
        <label className="block text-sm font-bold">Subheadline<input name="subheadline" defaultValue={article.subheadline ?? ""} className={f} /></label>
        <label className="block text-sm font-bold">Summary (shown on cards and at top of story)
          <textarea name="summary" rows={2} value={summary} onChange={(e) => setSummary(e.target.value)} maxLength={1000} className={f} />
        </label>
        <div>
          <div className="flex items-center justify-between">
            <span className="text-sm font-bold">Story <span className="font-normal text-gray-500">— Markdown: ## heading, **bold**, &gt; quote, - list, [link](url)</span></span>
            <div className="flex gap-1 text-xs font-bold">
              <button type="button" onClick={() => setPreview(false)} className={`rounded px-2 py-1 ${!preview ? "bg-ink text-white" : "bg-gray-100"}`}>Write</button>
              <button type="button" onClick={() => setPreview(true)} className={`rounded px-2 py-1 ${preview ? "bg-ink text-white" : "bg-gray-100"}`}>Preview</button>
            </div>
          </div>
          {!preview && !readOnly && (
            <div className="mt-1 flex flex-wrap gap-1 rounded-t border-2 border-b-0 border-gray-200 bg-gray-50 p-1 text-xs font-semibold" role="toolbar" aria-label="Insert block">
              {TOOLS.map((label) => <button key={label} type="button" onClick={() => runTool(label)} className="rounded bg-white px-2 py-1 shadow-sm hover:text-red">+ {label}</button>)}
            </div>
          )}
          <textarea ref={bodyRef} name="body" value={body} onChange={(e) => setBody(e.target.value)} rows={22} hidden={preview}
            className={`${f} mt-0 font-mono text-[15px] leading-relaxed`} />
          {preview && (
            <div className="mt-1 rounded border-2 border-gray-200 bg-gray-100 p-3">
              <div className="mb-2 flex gap-1 text-xs font-bold">
                {(["desktop", "mobile"] as const).map((w) => <button key={w} type="button" onClick={() => setWidth(w)} className={`rounded px-2 py-1 ${width === w ? "bg-ink text-white" : "bg-white"}`}>{w === "desktop" ? "🖥 Desktop" : "📱 Mobile"}</button>)}
              </div>
              <div className={`mx-auto bg-white p-4 ${width === "mobile" ? "max-w-[390px]" : "max-w-3xl"}`} dir={isRtl ? "rtl" : "ltr"}>
                <h1 className="mb-3 font-[family-name:var(--font-display)] text-3xl font-extrabold">{headline}</h1>
                {cover && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={cover} alt="" className="mb-4 w-full rounded" />
                )}
                {summary && <p className="mb-4 border-s-4 border-red ps-3 font-semibold">{summary}</p>}
                <StoryBody body={body} />
              </div>
            </div>
          )}
          {links && (
            <div className="mt-2 rounded border-2 border-ink bg-white p-3 text-sm">
              <div className="mb-2 flex items-center justify-between"><p className="font-bold">Link to a published story</p><button type="button" onClick={() => setLinks(null)} aria-label="Close">✕</button></div>
              <form className="mb-2 flex gap-1" onSubmit={async (e) => { e.preventDefault(); const q = new FormData(e.currentTarget).get("q"); setLinks(await suggestLinks(String(q ?? ""), article.language_code)); }}>
                <input name="q" defaultValue={headline} className={`${f} mt-0 py-1`} /><button className="rounded bg-ink px-3 text-white">Search</button>
              </form>
              <ul className="space-y-1">{links.map((l) => (
                <li key={l.id} className="flex items-center justify-between gap-2"><span className="truncate">{l.headline}</span>
                  <span className="flex shrink-0 gap-2"><button type="button" className="text-red underline" onClick={() => { insert(`{{related ${l.slug}}}`); setLinks(null); }}>Insert card</button>
                  <button type="button" className="underline" onClick={() => { insert(`[${l.headline}](${l.path})`); setLinks(null); }}>Insert link</button></span></li>
              ))}{!links.length && <li className="text-gray-500">No published stories match.</li>}</ul>
            </div>
          )}
          <div className="mt-1 flex justify-between text-xs text-gray-500">
            <span>{words} words · ~{Math.max(1, Math.round(words / 200))} min read</span>
            {!readOnly && (
              <label className="cursor-pointer font-bold text-red">+ Insert image
                <input type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={async (e) => {
                  const file = e.target.files?.[0]; if (!file) return;
                  const url = await upload(file);
                  if (url) { setBody((b) => `${b}\n\n![${file.name}](${url})\n`); setDirty(true); }
                }} />
              </label>
            )}
          </div>
        </div>
        <label className="block text-sm font-bold">Source attribution<input name="source_attribution" defaultValue={article.source_attribution ?? ""} placeholder="e.g. District administration press note; local residents" className={f} /></label>
      </fieldset>

      <div className="space-y-4">
        <div className="rounded-lg bg-white p-4 shadow-sm">
          {!readOnly && (
            <button disabled={pending} className="min-h-11 w-full rounded-full bg-ink font-bold text-white hover:bg-red disabled:opacity-50">{pending ? "Saving…" : article.id ? "Save changes" : "Create draft"}</button>
          )}
          {readOnly && <p className="text-sm text-gray-600">This story is locked for editing at its current stage.</p>}
          {state?.error && <p role="alert" className="mt-2 text-sm text-red">{state.error}</p>}
          {state?.ok && <p role="status" className="mt-2 text-sm text-green-700">{state.ok}</p>}
          {dirty && !state?.ok && !readOnly && <p className="mt-2 text-xs text-amber-700">Unsaved changes (backed up on this device)</p>}
        </div>

        <fieldset disabled={readOnly} className="space-y-3 rounded-lg bg-white p-4 text-sm shadow-sm">
          <label className="block font-bold">Language
            {article.id ? <><input type="hidden" name="language_code" value={article.language_code} /><p className="mt-1">{lang?.label}</p></> : (
              <select name="language_code" defaultValue={article.language_code} className={f}>{languages.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            )}
          </label>
          <label className="block font-bold">Story type
            <select name="article_type" value={articleType} onChange={(e) => setArticleType(e.target.value)} className={f}>{ARTICLE_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block font-bold">Priority
              <select name="priority" defaultValue={article.priority ?? "normal"} className={f}><option value="normal">Normal</option><option value="high">High</option><option value="urgent">⚡ Urgent</option></select>
            </label>
            <label className="block font-bold">Embargo until
              <input type="datetime-local" name="embargo_until" defaultValue={toLocal(article.embargo_until)} className={f} />
            </label>
          </div>
          <label className="block font-bold">Category
            <select name="category_id" defaultValue={article.category_id ?? ""} className={f}><option value="">—</option>{categories.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          </label>
          <label className="block font-bold">District
            <select value={district} onChange={(e) => { setDistrict(e.target.value); setPlace(""); }} className={f}><option value="">—</option>{districts.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
          </label>
          {places.some((p) => p.districtId === district) && (
            <label className="block font-bold">Block / panchayat / village
              <select value={place} onChange={(e) => setPlace(e.target.value)} className={f}><option value="">Whole district</option>{places.filter((p) => p.districtId === district).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
            </label>
          )}
          <input type="hidden" name="location_id" value={place || district} />
          <label className="block font-bold">Byline<input name="byline" defaultValue={article.byline ?? ""} placeholder="Defaults to your name" className={f} /></label>
          <label className="block font-bold">Tags (comma separated)<input name="tags" defaultValue={article.tags.join(", ")} className={f} /></label>
          <label className="flex items-center gap-2 font-bold"><input type="checkbox" name="is_breaking" defaultChecked={article.is_breaking} className="size-4 accent-red" /> Breaking news</label>
          {canFeature && <label className="flex items-center gap-2 font-bold"><input type="checkbox" name="is_featured" defaultChecked={article.is_featured} className="size-4 accent-red" /> Lead story on homepage</label>}
          {canFeature && <label className="flex items-center gap-2 font-bold"><input type="checkbox" name="is_editors_pick" defaultChecked={article.is_editors_pick} className="size-4 accent-red" /> Editor&apos;s pick</label>}
        </fieldset>

        <fieldset disabled={readOnly} className="space-y-3 rounded-lg bg-white p-4 text-sm shadow-sm">
          <p className="font-black uppercase">Cover image</p>
          {cover && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="aspect-video w-full rounded object-cover" />
          )}
          <input type="hidden" name="cover_image_url" value={cover} />
          {!readOnly && <input type="file" accept="image/jpeg,image/png,image/webp" className="text-xs" onChange={async (e) => {
            const file = e.target.files?.[0]; if (!file) return;
            const url = await upload(file); if (url) { setCover(url); setDirty(true); }
          }} />}
          {!readOnly && <button type="button" onClick={() => openPicker("cover")} className="block text-xs font-bold text-red underline">Choose from media library</button>}
          {uploading && <p className="text-xs">Uploading…</p>}
          {uploadError && <p className="text-xs text-red">{uploadError}</p>}
          {cover && !readOnly && <button type="button" onClick={() => setCover("")} className="text-xs text-red underline">Remove</button>}
          <label className="block font-bold">Caption / alt text<input name="cover_caption" defaultValue={article.cover_caption ?? ""} className={f} /></label>
          <label className="block font-bold">Photo credit<input name="cover_credit" defaultValue={article.cover_credit ?? ""} className={f} /></label>
        </fieldset>

        <fieldset disabled={readOnly} className="space-y-3 rounded-lg bg-white p-4 text-sm shadow-sm">
          <p className="font-black uppercase">Video &amp; gallery</p>
          <label className="block font-bold">YouTube link<input name="video_url" type="url" defaultValue={article.video_url ?? ""} placeholder="https://www.youtube.com/watch?v=…" className={f} /></label>
          <input type="hidden" name="gallery" value={JSON.stringify(gallery)} />
          {gallery.map((g, i) => (
            <div key={g.url} className="flex gap-2 rounded border p-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={g.url} alt="" className="size-14 shrink-0 rounded object-cover" />
              <div className="flex-1 space-y-1">
                <input value={g.caption ?? ""} onChange={(e) => setGallery(gallery.map((x, j) => j === i ? { ...x, caption: e.target.value } : x))} placeholder="Caption" className={`${f} mt-0 py-1`} />
                <input value={g.credit ?? ""} onChange={(e) => setGallery(gallery.map((x, j) => j === i ? { ...x, credit: e.target.value } : x))} placeholder="Credit" className={`${f} mt-0 py-1`} />
              </div>
              {!readOnly && <button type="button" aria-label="Remove photo" onClick={() => setGallery(gallery.filter((_, j) => j !== i))} className="self-start text-red">✕</button>}
            </div>
          ))}
          {!readOnly && <label className="block cursor-pointer font-bold text-red">+ Add gallery photos
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple hidden onChange={async (e) => {
              const files = Array.from(e.target.files ?? []);
              const added: { url: string }[] = [];
              for (const file of files) { const url = await upload(file); if (url) added.push({ url }); }
              setGallery((g) => [...g, ...added].slice(0, 40)); setDirty(true);
            }} />
          </label>}
        </fieldset>

        {articleType === "fact_check" && (
          <fieldset disabled={readOnly} className="space-y-3 rounded-lg border-2 border-red bg-white p-4 text-sm shadow-sm">
            <p className="font-black uppercase">Fact-check</p>
            <label className="block font-bold">Claim being checked<textarea name="fc_claim" rows={2} defaultValue={article.fact_check?.claim ?? ""} className={f} /></label>
            <label className="block font-bold">Claimed by<input name="fc_claimant" defaultValue={article.fact_check?.claimant ?? ""} placeholder="Person, page or viral post" className={f} /></label>
            <label className="block font-bold">Verdict
              <select name="fc_verdict" defaultValue={article.fact_check?.verdict ?? "unverified"} className={f}>
                <option value="true">True / सच</option><option value="mostly_true">Mostly true / ज़्यादातर सच</option><option value="misleading">Misleading / भ्रामक</option>
                <option value="false">False / झूठ</option><option value="unverified">Unverified / पुष्टि नहीं</option>
              </select>
            </label>
            <label className="block font-bold">One-line explanation<textarea name="fc_explanation" rows={2} defaultValue={article.fact_check?.explanation ?? ""} className={f} /></label>
          </fieldset>
        )}

        <fieldset disabled={readOnly} className="space-y-3 rounded-lg bg-white p-4 text-sm shadow-sm">
          <p className="font-black uppercase">SEO</p>
          <label className="block font-bold">URL slug
            <input name="slug" value={slug} onChange={(e) => { setSlug(e.target.value); setSlugTouched(true); }} className={`${f} font-mono text-xs`} />
          </label>
          <label className="block font-bold">Search title <span className="font-normal text-gray-500">{seoTitle.length}/60</span><input name="seo_title" value={seoTitle} onChange={(e) => setSeoTitle(e.target.value)} maxLength={120} className={f} /></label>
          <label className="block font-bold">Search description <span className="font-normal text-gray-500">{seoDesc.length}/160</span><textarea name="seo_description" rows={2} value={seoDesc} onChange={(e) => setSeoDesc(e.target.value)} maxLength={320} className={f} /></label>
          <div className="rounded border p-3">
            <p className="text-xs text-green-800">slash…/{article.language_code}/news/{slug || "…"}</p>
            <p className="text-base text-blue-800">{seoTitle || headline || "Headline"}</p>
            <p className="text-xs text-gray-600">{(seoDesc || summary || "").slice(0, 160)}</p>
          </div>
        </fieldset>

        <div className="rounded-lg bg-white p-4 text-sm shadow-sm">
          <p className="mb-2 font-black uppercase">Quality checklist</p>
          <ul className="space-y-1">{checks.map(([ok, label]) => <li key={label} className={ok ? "text-green-700" : "text-gray-500"}>{ok ? "✓" : "○"} {label}</li>)}</ul>
        </div>
      </div>
      {picker && (
        <div role="dialog" aria-modal="true" aria-label="Media library" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setPicker(null)}>
          <div className="max-h-[85vh] w-full max-w-4xl overflow-auto rounded-lg bg-white p-4" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex items-center gap-2">
              <p className="flex-1 font-black uppercase">Media library</p>
              <input placeholder="Search title, caption, credit" onChange={async (e) => setMedia(await listMedia(e.target.value))} className={`${f} mt-0 max-w-xs py-1`} />
              <button type="button" onClick={() => setPicker(null)} aria-label="Close" className="px-2 text-xl">✕</button>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {media.map((m) => (
                <button key={m.id} type="button" className="text-start text-xs hover:opacity-80" onClick={() => {
                  if (picker === "cover") { setCover(m.url); setDirty(true); }
                  else insert(`{{image ${m.url} | ${m.caption ?? ""} | ${m.credit ?? ""}}}`);
                  setPicker(null);
                }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={m.url} alt={m.alt ?? ""} className="aspect-video w-full rounded object-cover" />
                  <span className="mt-1 block truncate">{m.caption || m.title}</span>
                </button>
              ))}
              {!media.length && <p className="col-span-4 text-sm text-gray-500">No images yet. Upload one with the cover or gallery button; it will be saved here.</p>}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
