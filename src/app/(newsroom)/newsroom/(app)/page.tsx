import Link from "next/link";
import { PageTitle, StatusBadge } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { isEditor } from "@/lib/roles";
import { daysAgoDate } from "@/lib/time";
import { ReporterDesk } from "@/components/newsroom/ReporterDesk";

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const { denied } = await searchParams;
  const { db, profile, uid, permissions } = await requireNewsroom();
  const editor = isEditor(permissions);
  const since = daysAgoDate(1);
  const [{ data: statusRows }, { data: mine }, { data: today }, { count: newTips }, { data: myAssignments }, { data: urgent }] = await Promise.all([
    db.from("articles").select("status"),
    db.from("articles").select("id,headline,status,language_code,updated_at").eq("author_id", uid).order("updated_at", { ascending: false }).limit(8),
    db.from("article_views_daily").select("views").gte("day", since),
    editor ? db.from("news_tips").select("id", { count: "exact", head: true }).eq("status", "new") : Promise.resolve({ count: 0 }),
    db.from("editorial_assignments").select("id,title,deadline,priority,status,article_id").eq("assigned_to", uid).not("status", "in", "(done,cancelled,filed)").order("deadline", { ascending: true, nullsFirst: false }).limit(6),
    editor ? db.from("articles").select("id,headline,status,language_code").in("status", ["submitted", "in_review"]).or("priority.eq.urgent,is_breaking.eq.true").limit(6) : Promise.resolve({ data: [] as { id: string; headline: string; status: string; language_code: string }[] }),
  ]);
  const counts: Record<string, number> = {};
  (statusRows ?? []).forEach((r) => { counts[r.status] = (counts[r.status] ?? 0) + 1; });
  const views = (today ?? []).reduce((s, r) => s + r.views, 0);
  const tiles: [string, number | string, string][] = editor
    ? [["Awaiting review", (counts.submitted ?? 0) + (counts.in_review ?? 0), "/newsroom/review"],
       ["Approved, not live", counts.approved ?? 0, "/newsroom/articles?status=approved"],
       ["Published", counts.published ?? 0, "/newsroom/articles?status=published"],
       ["New tips", newTips ?? 0, "/newsroom/tips"],
       ["Views (today + yesterday)", views.toLocaleString("en-IN"), "/newsroom/analytics"]]
    : [["My drafts", counts.draft ?? 0, "/newsroom/articles?status=draft"],
       ["Changes requested", counts.changes_requested ?? 0, "/newsroom/articles?status=changes_requested"],
       ["Submitted", counts.submitted ?? 0, "/newsroom/articles?status=submitted"],
       ["Published", counts.published ?? 0, "/newsroom/articles?status=published"]];
  return (
    <>
      <PageTitle action={<Link href="/newsroom/articles/new" className="rounded-full bg-red px-5 py-2.5 font-bold text-white hover:bg-red-dark">+ New story</Link>}>
        Namaste, {profile.display_name || profile.full_name || "colleague"}
      </PageTitle>
      {denied && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm">Your role doesn&apos;t have access to that page. Ask an administrator if you need it.</p>}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {tiles.map(([label, n, href]) => (
          <Link key={label} href={href} className="rounded-lg border-b-4 border-red bg-white p-5 shadow-sm hover:shadow-md">
            <p className="text-3xl font-black">{n}</p><p className="mt-1 text-sm text-gray-600">{label}</p>
          </Link>
        ))}
      </div>
      {!editor && permissions.has("articles.create") && <ReporterDesk db={db} uid={uid} />}
      {(urgent ?? []).length > 0 && (
        <section className="mt-8 rounded-lg border-2 border-red bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-black uppercase text-red">⚡ Urgent / breaking waiting for review</h2>
          <ul className="divide-y">{(urgent ?? []).map((a) => <li key={a.id} className="py-2"><Link href={`/newsroom/articles/${a.id}`} className="font-semibold hover:text-red">{a.headline}</Link> <span className="text-xs text-gray-500">{a.language_code} · {a.status}</span></li>)}</ul>
        </section>
      )}
      <section className="mt-8 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="mb-3 flex justify-between font-black uppercase">My assignments <Link href="/newsroom/assignments?view=mine" className="text-sm font-bold normal-case text-red underline">All</Link></h2>
        {(myAssignments ?? []).length ? (
          <ul className="divide-y">{(myAssignments ?? []).map((x) => (
            <li key={x.id} className="flex items-center justify-between gap-2 py-2">
              <Link href={x.article_id ? `/newsroom/articles/${x.article_id}` : "/newsroom/assignments?view=mine"} className="font-semibold hover:text-red">{x.priority !== "normal" && <span className="me-1 text-xs font-black uppercase text-red">{x.priority}</span>}{x.title}</Link>
              <span className="shrink-0 text-xs text-gray-500">{x.deadline ? `due ${new Date(x.deadline).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" })}` : x.status}</span>
            </li>
          ))}</ul>
        ) : <p className="text-gray-500">Nothing assigned to you right now.</p>}
      </section>
      <section className="mt-8 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-black uppercase">My recent stories</h2>
        {mine?.length ? (
          <ul className="divide-y">
            {mine.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 py-3">
                <Link href={`/newsroom/articles/${a.id}`} className="font-semibold hover:text-red">{a.headline}</Link>
                <span className="flex shrink-0 items-center gap-2 text-xs text-gray-500">{a.language_code} <StatusBadge status={a.status} /></span>
              </li>
            ))}
          </ul>
        ) : <p className="text-gray-500">No stories yet. Start your first one.</p>}
      </section>
    </>
  );
}
