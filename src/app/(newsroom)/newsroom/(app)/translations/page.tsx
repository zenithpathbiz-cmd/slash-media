import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";

const DOT: Record<string, string> = { published: "bg-red text-white", scheduled: "bg-purple-500 text-white", approved: "bg-emerald-500 text-white", submitted: "bg-blue-500 text-white", in_review: "bg-amber-400", changes_requested: "bg-orange-400", draft: "bg-gray-300", unpublished: "bg-gray-600 text-white", archived: "bg-gray-100" };

export default async function Translations({ searchParams }: { searchParams: Promise<{ missing?: string }> }) {
  const { missing } = await searchParams;
  const { db } = await requireNewsroom("articles.view_all");
  const [{ data: langs }, { data: rows }] = await Promise.all([
    db.from("languages").select("code,native_name").eq("is_active", true).order("sort_order"),
    db.from("articles").select("id,translation_group,language_code,headline,status,updated_at").order("updated_at", { ascending: false }).limit(1000),
  ]);
  const groups = new Map<string, { title: string; updated: string; items: Map<string, { id: string; status: string }> }>();
  for (const r of rows ?? []) {
    const g = groups.get(r.translation_group) ?? { title: r.headline, updated: r.updated_at, items: new Map() };
    if (r.language_code === "hi" || !groups.has(r.translation_group)) g.title = r.headline;
    g.items.set(r.language_code, { id: r.id, status: r.status });
    groups.set(r.translation_group, g);
  }
  const L = langs ?? [];
  let list = [...groups.entries()].filter(([, g]) => [...g.items.values()].some((x) => x.status === "published"));
  if (missing) list = list.filter(([, g]) => !g.items.has(missing));
  return (
    <>
      <PageTitle>Translation desk</PageTitle>
      <p className="mb-3 text-sm text-gray-600">Published stories and their language editions. Click an empty cell&apos;s story, then use “+ Edition” to start a native-language version.</p>
      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="?" className={`rounded-full px-3 py-1 font-bold ${!missing ? "bg-ink text-white" : "bg-white"}`}>All</Link>
        {L.map((l) => <Link key={l.code} href={`?missing=${l.code}`} className={`rounded-full px-3 py-1 font-bold ${missing === l.code ? "bg-ink text-white" : "bg-white"}`}>Missing {l.native_name}</Link>)}
      </nav>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-xs">
          <thead className="bg-gray-50 text-left uppercase text-gray-500"><tr><th className="p-2">Story</th>{L.map((l) => <th key={l.code} className="p-2 text-center">{l.code}</th>)}</tr></thead>
          <tbody className="divide-y">
            {list.slice(0, 200).map(([gid, g]) => {
              const any = [...g.items.values()][0];
              return (
                <tr key={gid}>
                  <td className="max-w-xs p-2"><Link href={`/newsroom/articles/${any.id}`} className="font-semibold hover:text-red">{g.title}</Link></td>
                  {L.map((l) => {
                    const x = g.items.get(l.code);
                    return <td key={l.code} className="p-1 text-center">{x ? <Link href={`/newsroom/articles/${x.id}`} title={x.status} className={`inline-block rounded px-1.5 py-0.5 ${DOT[x.status]}`}>{x.status.slice(0, 3)}</Link> : <span className="text-gray-300">—</span>}</td>;
                  })}
                </tr>
              );
            })}
            {!list.length && <tr><td colSpan={L.length + 1} className="p-8 text-center text-gray-500">Nothing to show.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
