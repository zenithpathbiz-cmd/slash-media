import Link from "next/link";
import type { Session } from "@/lib/auth";
import { inr, istDate } from "@/lib/reporters";
import { nowMs } from "@/lib/time";

type Db = NonNullable<Session>["db"];

/** Reporter dashboard: own output, readership, earnings, feedback and ID card. */
export async function ReporterDesk({ db, uid }: { db: Db; uid: string }) {
  const [{ data: own }, { data: pays }, { data: card }, { data: feedback }, { count: tips }] = await Promise.all([
    db.from("articles").select("id,status,stats:article_stats(view_count)").eq("author_id", uid).limit(2000),
    db.from("reporter_payments").select("amount,status").eq("reporter_id", uid),
    db.from("reporter_id_cards").select("card_number,expires_at,status").eq("user_id", uid).eq("status", "active").maybeSingle(),
    db.from("editorial_reviews").select("note,to_status,created_at,article:articles!inner(id,headline,author_id)").eq("article.author_id", uid).not("note", "is", null).order("created_at", { ascending: false }).limit(5),
    db.from("news_tips").select("id", { count: "exact", head: true }).eq("assigned_to", uid),
  ]);
  const rows = own ?? [];
  const c = (s: string[]) => rows.filter((a) => s.includes(a.status)).length;
  const views = rows.reduce((t, a) => t + Number((a.stats as unknown as { view_count: number } | null)?.view_count ?? 0), 0);
  const money = (s: string) => (pays ?? []).filter((p) => p.status === s).reduce((t, p) => t + Number(p.amount), 0);
  const daysLeft = card ? Math.ceil((new Date(card.expires_at).getTime() - nowMs()) / 864e5) : null;
  const tiles: [string, string | number, string][] = [
    ["Submitted (all time)", rows.filter((a) => a.status !== "draft").length, "/newsroom/articles"],
    ["Approved / live", c(["approved", "scheduled", "published"]), "/newsroom/articles?status=published"],
    ["Sent back", c(["changes_requested"]), "/newsroom/articles?status=changes_requested"],
    ["Readers", views.toLocaleString("en-IN"), "/newsroom/articles?status=published"],
    ["Earned (paid)", inr(money("paid")), "/newsroom/payments"],
    ["Pending payment", inr(money("approved") + money("requested")), "/newsroom/payments"],
  ];
  return (
    <section className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-black uppercase">My reporting desk</h2>
        <div className="flex gap-2">
          <Link href="/newsroom/file" className="rounded-full bg-red px-4 py-2 text-sm font-bold text-white">📱 File from the field</Link>
          <Link href="/newsroom/id-card" className="rounded-full border-2 border-ink px-4 py-2 text-sm font-bold">
            {card ? `ID ${card.card_number}${daysLeft !== null && daysLeft <= 30 ? ` · ${daysLeft < 0 ? "expired" : `${daysLeft}d left`}` : ""}` : "My ID card"}
          </Link>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {tiles.map(([l, n, href]) => <Link key={l} href={href} className="rounded-lg bg-white p-4 shadow-sm hover:shadow-md"><p className="text-2xl font-black">{n}</p><p className="text-xs text-gray-600">{l}</p></Link>)}
      </div>
      {!!tips && <p className="mt-3 text-sm"><Link href="/newsroom/tips?view=mine" className="font-bold text-red underline">{tips} reader tip{tips === 1 ? "" : "s"} assigned to you →</Link></p>}
      <div className="mt-4 rounded-lg bg-white p-5 shadow-sm">
        <h3 className="mb-2 font-black uppercase">Editorial feedback</h3>
        {(feedback ?? []).length ? (
          <ul className="divide-y">{(feedback ?? []).map((f, i) => {
            const a = f.article as unknown as { id: string; headline: string };
            return <li key={i} className="py-2 text-sm"><Link href={`/newsroom/articles/${a.id}`} className="font-semibold hover:text-red">{a.headline}</Link>
              <span className="ms-2 text-xs text-gray-500">{f.to_status.replace("_", " ")} · {istDate(f.created_at)}</span><p className="text-gray-700">“{f.note}”</p></li>;
          })}</ul>
        ) : <p className="text-sm text-gray-500">No notes from editors yet.</p>}
      </div>
    </section>
  );
}
