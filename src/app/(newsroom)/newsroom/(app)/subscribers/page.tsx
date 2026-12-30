import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";

export default async function Subscribers() {
  const { db } = await requireNewsroom("subscribers.view");
  const [{ data: rows, count }, { data: byLang }] = await Promise.all([
    db.from("newsletter_subscribers").select("email,language_code,status,created_at", { count: "exact" }).order("created_at", { ascending: false }).limit(200),
    db.from("newsletter_subscribers").select("language_code,status"),
  ]);
  const stats = new Map<string, number>();
  (byLang ?? []).filter((r) => r.status !== "unsubscribed").forEach((r) => stats.set(r.language_code ?? "—", (stats.get(r.language_code ?? "—") ?? 0) + 1));
  return (
    <>
      <PageTitle action={<Link href="/newsroom/subscribers/export" prefetch={false} className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-white hover:bg-red">Download CSV</Link>}>Newsletter subscribers</PageTitle>
      <div className="mb-6 flex flex-wrap gap-3">
        <div className="rounded-lg bg-white p-4 shadow-sm"><p className="text-3xl font-black">{count ?? 0}</p><p className="text-sm text-gray-600">total sign-ups</p></div>
        {[...stats.entries()].map(([l, n]) => <div key={l} className="rounded-lg bg-white p-4 shadow-sm"><p className="text-2xl font-black">{n}</p><p className="text-sm text-gray-600">{l}</p></div>)}
      </div>
      <p className="mb-3 text-sm text-gray-600">Status stays “pending” until confirmation emails are switched on (needs an email provider). Only email people who have not unsubscribed.</p>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500"><tr><th className="p-3">Email</th><th className="p-3">Edition</th><th className="p-3">Status</th><th className="p-3">Joined</th></tr></thead>
          <tbody className="divide-y">{(rows ?? []).map((r) => (
            <tr key={r.email}><td className="p-3 font-mono">{r.email}</td><td className="p-3">{r.language_code}</td><td className="p-3">{r.status}</td><td className="p-3 text-gray-500">{new Date(r.created_at).toLocaleDateString("en-IN")}</td></tr>
          ))}{!rows?.length && <tr><td colSpan={4} className="p-8 text-center text-gray-500">No subscribers yet.</td></tr>}</tbody>
        </table>
      </div>
    </>
  );
}
