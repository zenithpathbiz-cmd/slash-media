import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { isEditor } from "@/lib/roles";

const STATUSES = ["new", "reviewing", "verified", "rejected", "converted"];

async function updateTip(form: FormData) {
  "use server";
  const { db } = await requireNewsroom();
  await db.from("news_tips").update({
    status: String(form.get("status")), internal_notes: String(form.get("internal_notes") ?? "") || null, updated_at: new Date().toISOString(),
  }).eq("id", String(form.get("id")));
  revalidatePath("/newsroom/tips");
}

export default async function Tips({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status = "new" } = await searchParams;
  const { db, profile } = await requireNewsroom();
  if (!isEditor(profile.role)) redirect("/newsroom");
  const { data } = await db.from("news_tips").select("*, district:geographic_locations(names)").eq("status", status).order("created_at", { ascending: false }).limit(100);
  return (
    <>
      <PageTitle>News tips</PageTitle>
      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        {STATUSES.map((s) => <a key={s} href={`?status=${s}`} className={`rounded-full px-4 py-1.5 font-bold ${s === status ? "bg-ink text-white" : "bg-white"}`}>{s}</a>)}
      </nav>
      <div className="space-y-4">
        {(data ?? []).map((tip) => (
          <article key={tip.id} className="rounded-lg bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="text-lg font-bold">{tip.title}</h2>
              <span className="font-mono text-xs text-gray-500">{tip.reference_code} · {new Date(tip.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap">{tip.details}</p>
            <p className="mt-2 text-sm text-gray-600">
              {[tip.district?.names?.hi, tip.location_text, tip.language_code].filter(Boolean).join(" · ")}
            </p>
            <p className="mt-1 text-sm">
              {tip.is_confidential && <span className="me-2 rounded bg-red px-2 py-0.5 text-xs font-bold text-white">CONFIDENTIAL — do not publish identity</span>}
              {tip.name && <>From: <strong>{tip.name}</strong> </>}{tip.contact && <span className="font-mono">{tip.contact}</span>}
            </p>
            <form action={updateTip} className="mt-3 flex flex-wrap gap-2">
              <input type="hidden" name="id" value={tip.id} />
              <select name="status" defaultValue={tip.status} className="rounded border-2 px-2 py-1.5 text-sm">{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
              <input name="internal_notes" defaultValue={tip.internal_notes ?? ""} placeholder="Internal notes (never public)" className="min-w-48 flex-1 rounded border-2 px-2 py-1.5 text-sm" />
              <button className="rounded-full bg-ink px-4 text-sm font-bold text-white">Update</button>
            </form>
          </article>
        ))}
        {!data?.length && <p className="rounded-lg bg-white p-8 text-center text-gray-500">No tips with status “{status}”.</p>}
      </div>
    </>
  );
}
