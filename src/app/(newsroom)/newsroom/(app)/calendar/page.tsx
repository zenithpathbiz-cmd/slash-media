import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { todayIST } from "@/lib/time";

type Item = { day: string; time: string; label: string; href: string; kind: "deadline" | "scheduled" | "embargo" | "published" };
const KIND: Record<Item["kind"], string> = { deadline: "bg-amber-100 text-amber-900", scheduled: "bg-purple-100 text-purple-900", embargo: "bg-gray-800 text-white", published: "bg-red/10 text-red-dark" };
const istDay = (iso: string) => new Date(new Date(iso).getTime() + 5.5 * 3600_000).toISOString().slice(0, 10);
const istTime = (iso: string) => new Date(iso).toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata", hour: "2-digit", minute: "2-digit" });

export default async function Calendar({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month } = await searchParams;
  const { db } = await requireNewsroom();
  const ym = month && /^\d{4}-\d{2}$/.test(month) ? month : todayIST().slice(0, 7);
  const [y, m] = ym.split("-").map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1)); const end = new Date(Date.UTC(y, m, 1));
  const from = new Date(start.getTime() - 5.5 * 3600_000).toISOString(); const to = new Date(end.getTime() - 5.5 * 3600_000).toISOString();
  const [{ data: asg }, { data: sched }, { data: emb }, { data: pub }] = await Promise.all([
    db.from("editorial_assignments").select("id,title,deadline,status").gte("deadline", from).lt("deadline", to).not("status", "eq", "cancelled"),
    db.from("articles").select("id,headline,scheduled_for").eq("status", "scheduled").gte("scheduled_for", from).lt("scheduled_for", to),
    db.from("articles").select("id,headline,embargo_until").gte("embargo_until", from).lt("embargo_until", to),
    db.from("articles").select("id,headline,published_at").eq("status", "published").gte("published_at", from).lt("published_at", to).limit(300),
  ]);
  const items: Item[] = [
    ...(asg ?? []).map((a) => ({ day: istDay(a.deadline!), time: istTime(a.deadline!), label: `Due: ${a.title}`, href: "/newsroom/assignments", kind: "deadline" as const })),
    ...(sched ?? []).map((a) => ({ day: istDay(a.scheduled_for!), time: istTime(a.scheduled_for!), label: a.headline, href: `/newsroom/articles/${a.id}`, kind: "scheduled" as const })),
    ...(emb ?? []).map((a) => ({ day: istDay(a.embargo_until!), time: istTime(a.embargo_until!), label: `Embargo lifts: ${a.headline}`, href: `/newsroom/articles/${a.id}`, kind: "embargo" as const })),
    ...(pub ?? []).map((a) => ({ day: istDay(a.published_at!), time: istTime(a.published_at!), label: a.headline, href: `/newsroom/articles/${a.id}`, kind: "published" as const })),
  ];
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (start.getUTCDay() + 6) % 7; // Monday first
  const prev = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 7);
  const today = todayIST();
  return (
    <>
      <PageTitle action={<div className="flex items-center gap-2 text-sm"><Link href={`?month=${prev}`} className="rounded-full bg-white px-3 py-1 font-bold">←</Link><span className="font-bold">{start.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</span><Link href={`?month=${next}`} className="rounded-full bg-white px-3 py-1 font-bold">→</Link></div>}>Editorial calendar</PageTitle>
      <div className="mb-3 flex flex-wrap gap-2 text-xs">{(Object.keys(KIND) as Item["kind"][]).map((k) => <span key={k} className={`rounded px-2 py-0.5 ${KIND[k]}`}>{k}</span>)}</div>
      <div className="grid grid-cols-7 gap-1 text-xs">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => <div key={d} className="p-1 text-center font-bold text-gray-500">{d}</div>)}
        {Array.from({ length: lead }).map((_, i) => <div key={`x${i}`} />)}
        {Array.from({ length: days }).map((_, i) => {
          const day = `${ym}-${String(i + 1).padStart(2, "0")}`;
          const its = items.filter((x) => x.day === day).sort((a, b) => a.time.localeCompare(b.time));
          return (
            <div key={day} className={`min-h-28 rounded bg-white p-1.5 shadow-sm ${day === today ? "ring-2 ring-red" : ""}`}>
              <p className="mb-1 font-bold">{i + 1}</p>
              <ul className="space-y-0.5">
                {its.slice(0, 5).map((x, j) => <li key={j}><Link href={x.href} className={`block truncate rounded px-1 ${KIND[x.kind]}`} title={`${x.time} ${x.label}`}>{x.time} {x.label}</Link></li>)}
                {its.length > 5 && <li className="text-gray-500">+{its.length - 5} more</li>}
              </ul>
            </div>
          );
        })}
      </div>
    </>
  );
}
