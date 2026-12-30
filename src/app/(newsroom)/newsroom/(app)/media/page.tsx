import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { MediaUploader } from "@/components/newsroom/MediaUploader";
import { requireNewsroom } from "@/lib/auth";

const LICENSES = ["staff", "agency", "contributor", "creative_commons", "licensed", "handout", "unknown"];

async function updateAsset(form: FormData) {
  "use server";
  const { db } = await requireNewsroom();
  const id = String(form.get("id"));
  const clean = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max) || null;
  const { error } = await db.from("media_assets").update({
    title: clean("title", 200), alt: clean("alt", 500), caption: clean("caption", 1000), credit: clean("credit", 200),
    license: LICENSES.includes(String(form.get("license"))) ? String(form.get("license")) : "unknown", rights_notes: clean("rights_notes", 1000),
    tags: String(form.get("tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean).slice(0, 20),
  }).eq("id", id);
  revalidatePath("/newsroom/media");
  if (error) redirect(`/newsroom/media?error=${encodeURIComponent(error.message)}`);
}

async function deleteAsset(form: FormData) {
  "use server";
  const { db } = await requireNewsroom();
  const id = String(form.get("id"));
  const { data } = await db.from("media_assets").select("storage_path").eq("id", id).maybeSingle();
  const { error } = await db.from("media_assets").delete().eq("id", id);
  if (!error && data?.storage_path) await db.storage.from("media").remove([data.storage_path]);
  revalidatePath("/newsroom/media");
  if (error) redirect(`/newsroom/media?error=${encodeURIComponent("You can delete only your own uploads")}`);
}

export default async function MediaLibrary({ searchParams }: { searchParams: Promise<{ q?: string; license?: string; error?: string }> }) {
  const { q = "", license = "", error } = await searchParams;
  const { db, uid, permissions } = await requireNewsroom();
  let query = db.from("media_assets").select("*").order("created_at", { ascending: false }).limit(120);
  if (q) query = query.or(`title.ilike.%${q.replace(/[%_,()]/g, "")}%,caption.ilike.%${q.replace(/[%_,()]/g, "")}%,credit.ilike.%${q.replace(/[%_,()]/g, "")}%`);
  if (license) query = query.eq("license", license);
  const { data: rows } = await query;
  const shaCount = new Map<string, number>();
  (rows ?? []).forEach((r) => r.sha256 && shaCount.set(r.sha256, (shaCount.get(r.sha256) ?? 0) + 1));
  const f = "w-full rounded border-2 border-gray-200 px-2 py-1 text-xs";
  return (
    <>
      <PageTitle>Media library</PageTitle>
      {error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{error}</p>}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <form className="flex flex-1 flex-wrap gap-2">
          <input name="q" defaultValue={q} placeholder="Search title, caption, credit" className="min-w-48 flex-1 rounded border-2 bg-white px-3 py-2 text-sm" />
          <select name="license" defaultValue={license} className="rounded border-2 bg-white px-2 py-2 text-sm"><option value="">All rights</option>{LICENSES.map((l) => <option key={l} value={l}>{l.replace("_", " ")}</option>)}</select>
          <button className="rounded-full bg-ink px-4 text-sm font-bold text-white">Filter</button>
        </form>
        {permissions.has("media.upload") && <MediaUploader uid={uid} />}
      </div>
      <p className="mb-4 text-xs text-gray-500">Always record the photographer credit and usage rights. Identical files are detected and reused automatically.</p>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {(rows ?? []).map((m) => {
          const mine = m.uploaded_by === uid;
          const canEdit = mine || permissions.has("articles.edit_any");
          return (
            <div key={m.id} className="overflow-hidden rounded-lg bg-white shadow-sm">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={m.url} alt={m.alt ?? ""} loading="lazy" className="aspect-video w-full object-cover" />
              <div className="space-y-1 p-2 text-xs">
                <div className="flex flex-wrap gap-1">
                  <span className={`rounded px-1.5 ${m.license === "unknown" ? "bg-amber-100 text-amber-800" : "bg-gray-100"}`}>{m.license.replace("_", " ")}</span>
                  {m.size_bytes && <span className="rounded bg-gray-100 px-1.5">{Math.round(m.size_bytes / 1024)} KB</span>}
                  {(shaCount.get(m.sha256 ?? "") ?? 0) > 1 && <span className="rounded bg-red px-1.5 text-white">duplicate</span>}
                </div>
                {canEdit ? (
                  <details>
                    <summary className="cursor-pointer truncate font-semibold">{m.caption || m.title || "Add details"}</summary>
                    <form action={updateAsset} className="mt-1 space-y-1">
                      <input type="hidden" name="id" value={m.id} />
                      <input name="title" defaultValue={m.title ?? ""} placeholder="Title" className={f} />
                      <input name="caption" defaultValue={m.caption ?? ""} placeholder="Caption" className={f} />
                      <input name="alt" defaultValue={m.alt ?? ""} placeholder="Alt text (describe the image)" className={f} />
                      <input name="credit" defaultValue={m.credit ?? ""} placeholder="Credit / photographer" className={f} />
                      <select name="license" defaultValue={m.license} className={f}>{LICENSES.map((l) => <option key={l} value={l}>{l.replace("_", " ")}</option>)}</select>
                      <input name="rights_notes" defaultValue={m.rights_notes ?? ""} placeholder="Usage rights notes" className={f} />
                      <input name="tags" defaultValue={m.tags.join(", ")} placeholder="Tags, comma separated" className={f} />
                      <button className="rounded-full bg-ink px-3 py-1 font-bold text-white">Save</button>
                    </form>
                  </details>
                ) : <p className="truncate font-semibold">{m.caption || m.title}</p>}
                {m.credit && <p className="truncate text-gray-500">© {m.credit}</p>}
                <div className="flex items-center justify-between pt-1">
                  <a href={m.url} target="_blank" rel="noopener noreferrer" className="text-red underline">Open</a>
                  {(mine || permissions.has("settings.manage")) && <form action={deleteAsset}><input type="hidden" name="id" value={m.id} /><button className="text-gray-500 underline">Delete</button></form>}
                </div>
              </div>
            </div>
          );
        })}
        {!rows?.length && <p className="col-span-full rounded-lg bg-white p-8 text-center text-gray-500">No media yet.</p>}
      </div>
    </>
  );
}
