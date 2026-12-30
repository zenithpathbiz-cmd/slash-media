import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { diffWords } from "@/lib/diff";

export default async function Compare({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ v?: string }> }) {
  const { id } = await params;
  const { v } = await searchParams;
  const { db } = await requireNewsroom();
  const [{ data: cur }, { data: ver }] = await Promise.all([
    db.from("articles").select("headline,subheadline,summary,body").eq("id", id).maybeSingle(),
    db.from("article_versions").select("version_number,headline,subheadline,summary,body,created_at").eq("id", v ?? "").eq("article_id", id).maybeSingle(),
  ]);
  if (!cur || !ver) notFound();
  const fields: [string, string, string][] = [
    ["Headline", ver.headline, cur.headline], ["Subheadline", ver.subheadline ?? "", cur.subheadline ?? ""],
    ["Summary", ver.summary ?? "", cur.summary ?? ""], ["Story", ver.body, cur.body],
  ];
  return (
    <>
      <PageTitle action={<Link href={`/newsroom/articles/${id}`} className="text-sm font-bold underline">← Back to story</Link>}>Compare v{ver.version_number} with current</PageTitle>
      <p className="mb-4 text-sm"><span className="rounded bg-red/15 px-1 text-red-dark line-through">removed</span> · <span className="rounded bg-green-100 px-1 text-green-800">added</span> · saved {new Date(ver.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
      <div className="space-y-4">
        {fields.map(([label, a, b]) => (
          <section key={label} className="rounded-lg bg-white p-4 shadow-sm">
            <p className="mb-2 text-xs font-black uppercase text-gray-500">{label}{a === b && " · no change"}</p>
            <p className="whitespace-pre-wrap leading-relaxed">
              {diffWords(a, b).map((p, i) => p.kind === "same" ? <span key={i}>{p.text}</span>
                : p.kind === "add" ? <ins key={i} className="rounded bg-green-100 text-green-900 no-underline">{p.text}</ins>
                : <del key={i} className="rounded bg-red/15 text-red-dark">{p.text}</del>)}
            </p>
          </section>
        ))}
      </div>
    </>
  );
}
