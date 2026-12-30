import Link from "next/link";
import { PageTitle, StatusBadge } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { STATUSES, STATUS_LABELS } from "@/lib/roles";

type SP = Promise<{ status?: string; lang?: string; q?: string; mine?: string }>;

export default async function Articles({ searchParams }: { searchParams: SP }) {
  const { status, lang, q, mine } = await searchParams;
  const { db, uid } = await requireNewsroom();
  let query = db.from("articles").select("id,headline,status,language_code,byline,updated_at,published_at,is_breaking,article_type")
    .order("updated_at", { ascending: false }).limit(100);
  if (status) query = query.eq("status", status);
  if (lang) query = query.eq("language_code", lang);
  if (mine) query = query.eq("author_id", uid);
  if (q) query = query.ilike("headline", `%${q.replace(/[%_]/g, "")}%`);
  const [{ data: rows }, { data: langs }] = await Promise.all([query, db.from("languages").select("code,native_name").order("sort_order")]);
  const sel = "rounded border-2 border-gray-200 bg-white px-3 py-2 text-sm";
  return (
    <>
      <PageTitle action={<Link href="/newsroom/articles/new" className="rounded-full bg-red px-5 py-2.5 font-bold text-white">+ New story</Link>}>Articles</PageTitle>
      <form className="mb-4 flex flex-wrap gap-2">
        <input name="q" defaultValue={q} placeholder="Search headlines…" className={`${sel} flex-1`} />
        <select name="status" defaultValue={status ?? ""} className={sel}><option value="">All statuses</option>{STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}</select>
        <select name="lang" defaultValue={lang ?? ""} className={sel}><option value="">All languages</option>{(langs ?? []).map((l) => <option key={l.code} value={l.code}>{l.native_name}</option>)}</select>
        <label className="flex items-center gap-1 text-sm"><input type="checkbox" name="mine" value="1" defaultChecked={!!mine} /> Mine</label>
        <button className="rounded-full bg-ink px-5 text-sm font-bold text-white">Filter</button>
      </form>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500"><tr><th className="p-3">Headline</th><th className="p-3">Lang</th><th className="p-3">Status</th><th className="p-3">Byline</th><th className="p-3">Updated</th></tr></thead>
          <tbody className="divide-y">
            {(rows ?? []).map((a) => (
              <tr key={a.id} className="hover:bg-soft">
                <td className="p-3"><Link href={`/newsroom/articles/${a.id}`} className="font-semibold hover:text-red">{a.is_breaking && <span className="me-1 text-red">●</span>}{a.headline}</Link></td>
                <td className="p-3">{a.language_code}</td>
                <td className="p-3"><StatusBadge status={a.status} /></td>
                <td className="p-3 text-gray-600">{a.byline}</td>
                <td className="p-3 whitespace-nowrap text-gray-500">{new Date(a.updated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={5} className="p-8 text-center text-gray-500">No articles match.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
