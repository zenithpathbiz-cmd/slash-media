import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleEditor, type EditorArticle } from "@/components/newsroom/ArticleEditor";
import { PageTitle, StatusBadge } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { availableActions, canPublish, isEditor, type Status } from "@/lib/roles";
import { editorOptions } from "../editor-data";
import { addCorrection, changeStatus, createTranslation, deleteDraft, restoreVersion } from "../actions";

type P = { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | undefined>> };
const ist = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function EditArticle({ params, searchParams }: P) {
  const { id } = await params;
  const sp = await searchParams;
  const { db, profile, uid, permissions } = await requireNewsroom();
  const { data: a } = await db.from("articles").select("*").eq("id", id).maybeSingle();
  if (!a) notFound();
  const [opts, { data: reviews }, { data: versions }, { data: siblings }, { data: stats }] = await Promise.all([
    editorOptions(db, profile),
    db.from("editorial_reviews").select("id,from_status,to_status,note,created_at,reviewer_id").eq("article_id", id).order("created_at", { ascending: false }),
    db.from("article_versions").select("id,version_number,headline,created_at").eq("article_id", id).order("version_number", { ascending: false }).limit(20),
    db.from("articles").select("id,language_code,status").eq("translation_group", a.translation_group),
    db.from("article_stats").select("view_count").eq("article_id", id).maybeSingle(),
  ]);
  const isAuthor = a.author_id === uid;
  const status = a.status as Status;
  const editor = isEditor(permissions);
  const readOnly = !(editor || (isAuthor && ["draft", "submitted", "changes_requested"].includes(status)));
  const actions = availableActions(permissions, status, isAuthor);
  const existing = new Set((siblings ?? []).map((s) => s.language_code));
  const missingLangs = opts.languages.filter((l) => !existing.has(l.value));
  const live = status === "published" || (status === "scheduled" && a.scheduled_for && new Date(a.scheduled_for) <= new Date());
  const btn = { primary: "bg-red text-white hover:bg-red-dark", neutral: "bg-ink text-white hover:bg-gray-700", danger: "border-2 border-red text-red hover:bg-red hover:text-white" };

  return (
    <>
      <PageTitle action={<div className="flex items-center gap-2 text-sm"><StatusBadge status={status} />{live && <Link href={`/${a.language_code}/news/${a.slug}`} target="_blank" className="font-bold text-red underline">View live ↗</Link>}<span className="text-gray-500">{stats?.view_count ?? 0} views</span></div>}>
        Edit story
      </PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      {sp.moved && <p role="status" className="mb-4 rounded bg-green-50 p-3 text-sm text-green-800">Moved to “{sp.moved.replace("_", " ")}”.</p>}
      {sp.created && <p role="status" className="mb-4 rounded bg-green-50 p-3 text-sm text-green-800">Draft created.</p>}
      {sp.restored && <p role="status" className="mb-4 rounded bg-green-50 p-3 text-sm text-green-800">Previous version restored (the replaced text is kept in history).</p>}

      {actions.length > 0 && (
        <section className="mb-6 rounded-lg border-s-8 border-red bg-white p-4 shadow-sm">
          <p className="mb-3 text-sm font-black uppercase">Editorial workflow</p>
          <div className="flex flex-wrap items-end gap-3">
            {actions.map((act) => (
              <form key={act.to} action={changeStatus} className="flex flex-wrap items-end gap-2">
                <input type="hidden" name="id" value={id} /><input type="hidden" name="to" value={act.to} />
                {act.needsTime && <input type="datetime-local" name="scheduled_for" required className="rounded border-2 px-2 py-1.5 text-sm" aria-label="Publish time (IST)" />}
                {act.needsNote && <input name="note" required placeholder="Reason / note for reporter" className="w-56 rounded border-2 px-2 py-1.5 text-sm" />}
                {!act.needsNote && <input name="note" placeholder="Note (optional)" className="hidden w-40 rounded border-2 px-2 py-1.5 text-sm md:block" />}
                <button className={`min-h-10 rounded-full px-4 text-sm font-bold ${btn[act.tone]}`}>{act.label}</button>
              </form>
            ))}
          </div>
          <p className="mt-2 text-xs text-gray-500">Times are IST. Every move is logged with your name.</p>
        </section>
      )}

      <ArticleEditor uid={uid} readOnly={readOnly} canFeature={canPublish(permissions)} {...opts} article={a as EditorArticle} />

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <section className="rounded-lg bg-white p-4 text-sm shadow-sm">
          <p className="mb-3 font-black uppercase">Review history</p>
          <ul className="space-y-3">
            {(reviews ?? []).map((r) => (
              <li key={r.id} className="border-s-2 border-gray-200 ps-3">
                <p><StatusBadge status={r.from_status} /> → <StatusBadge status={r.to_status} /></p>
                {r.note && <p className="mt-1 italic">“{r.note}”</p>}
                <p className="text-xs text-gray-500">{ist(r.created_at)}</p>
              </li>
            ))}
            {!reviews?.length && <li className="text-gray-400">No moves yet.</li>}
          </ul>
        </section>
        <section className="rounded-lg bg-white p-4 text-sm shadow-sm">
          <p className="mb-3 font-black uppercase">Versions</p>
          <ul className="space-y-2">
            {(versions ?? []).map((v) => (
              <li key={v.id} className="flex items-center justify-between gap-2">
                <span><strong>v{v.version_number}</strong> · {ist(v.created_at)}<br /><span className="text-gray-500">{v.headline.slice(0, 60)}</span></span>
                {!readOnly && <form action={restoreVersion}><input type="hidden" name="id" value={id} /><input type="hidden" name="version" value={v.id} /><button className="text-xs font-bold text-red underline">Restore</button></form>}
              </li>
            ))}
            {!versions?.length && <li className="text-gray-400">Versions appear after the first edit.</li>}
          </ul>
        </section>
        <section className="space-y-5 rounded-lg bg-white p-4 text-sm shadow-sm">
          <div>
            <p className="mb-2 font-black uppercase">Language editions</p>
            <ul className="flex flex-wrap gap-2">
              {(siblings ?? []).map((s) => <li key={s.id}><Link href={`/newsroom/articles/${s.id}`} className={`inline-block rounded border px-2 py-1 ${s.id === id ? "border-red font-bold" : ""}`}>{s.language_code} · {s.status}</Link></li>)}
            </ul>
            {missingLangs.length > 0 && (
              <form action={createTranslation} className="mt-3 flex gap-2">
                <input type="hidden" name="id" value={id} />
                <select name="language_code" className="flex-1 rounded border-2 px-2 py-1.5">{missingLangs.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}</select>
                <button className="rounded-full bg-ink px-3 font-bold text-white">+ Edition</button>
              </form>
            )}
            <p className="mt-1 text-xs text-gray-500">Creates a draft for the language desk to rewrite in natural local language.</p>
          </div>
          {editor && live && (
            <form action={addCorrection} className="space-y-2">
              <p className="font-black uppercase">Add public correction</p>
              <input type="hidden" name="id" value={id} />
              <textarea name="note" rows={2} required placeholder="What was corrected" className="w-full rounded border-2 px-2 py-1.5" />
              <button className="rounded-full border-2 border-ink px-3 py-1 font-bold">Publish correction</button>
            </form>
          )}
          {status === "draft" && (isAuthor || permissions.has("articles.delete")) && (
            <form action={deleteDraft}><input type="hidden" name="id" value={id} /><button className="text-xs text-red underline">Delete this draft</button></form>
          )}
        </section>
      </div>
    </>
  );
}
