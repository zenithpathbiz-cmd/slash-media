import Link from "next/link";
import { redirect } from "next/navigation";
import { PageTitle, StatusBadge } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { isEditor } from "@/lib/roles";

export default async function Review() {
  const { db, profile } = await requireNewsroom();
  if (!isEditor(profile.role)) redirect("/newsroom");
  const { data } = await db.from("articles").select("id,headline,status,language_code,byline,updated_at,is_breaking")
    .in("status", ["submitted", "in_review", "approved"]).order("is_breaking", { ascending: false }).order("updated_at", { ascending: true });
  const groups = ["submitted", "in_review", "approved"] as const;
  return (
    <>
      <PageTitle>Review queue</PageTitle>
      <div className="grid gap-6 lg:grid-cols-3">
        {groups.map((g) => {
          const items = (data ?? []).filter((a) => a.status === g);
          return (
            <section key={g} className="rounded-lg bg-white p-4 shadow-sm">
              <h2 className="mb-3 flex items-center justify-between font-black uppercase"><StatusBadge status={g} /><span className="text-gray-400">{items.length}</span></h2>
              <ul className="space-y-2">
                {items.map((a) => (
                  <li key={a.id}><Link href={`/newsroom/articles/${a.id}`} className="block rounded border p-3 hover:border-red">
                    {a.is_breaking && <span className="text-xs font-black text-red">BREAKING · </span>}
                    <span className="font-semibold">{a.headline}</span>
                    <span className="mt-1 block text-xs text-gray-500">{a.language_code} · {a.byline} · waiting since {new Date(a.updated_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "short", timeStyle: "short" })}</span>
                  </Link></li>
                ))}
                {!items.length && <li className="text-sm text-gray-400">Nothing here.</li>}
              </ul>
            </section>
          );
        })}
      </div>
    </>
  );
}
