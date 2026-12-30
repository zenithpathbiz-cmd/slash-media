import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { TIP_TYPES } from "@/lib/reporters";

const STATUSES = ["new", "reviewing", "verified", "rejected", "converted"];
const typeLabel = Object.fromEntries(TIP_TYPES) as Record<string, string>;
const ist = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

async function updateTip(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("tips.manage");
  const { error } = await db.from("news_tips").update({
    status: String(form.get("status")), internal_notes: String(form.get("internal_notes") ?? "") || null,
    priority: String(form.get("priority") ?? "normal"), assigned_to: String(form.get("assigned_to") ?? "") || null,
    updated_at: new Date().toISOString(),
  }).eq("id", String(form.get("id")));
  if (error) redirect(`/newsroom/tips?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/newsroom/tips");
}

async function convertTip(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("tips.manage");
  const deadline = String(form.get("deadline") ?? "");
  const { error } = await db.rpc("tip_to_assignment", {
    p_tip: String(form.get("id")), p_assignee: String(form.get("assignee")),
    p_deadline: deadline ? new Date(`${deadline}:00+05:30`).toISOString() : null, p_priority: String(form.get("priority") ?? "normal"),
  });
  if (error) redirect(`/newsroom/tips?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/newsroom/tips");
  redirect("/newsroom/assignments");
}

type Tip = { id: string; reference_code: string; title: string; details: string; tip_type: string; status: string; priority: string; location_text: string | null;
  language_code: string | null; is_confidential: boolean; name: string | null; contact: string | null; internal_notes: string | null; assigned_to: string | null;
  assignment_id: string | null; created_at: string; district: { names: Record<string, string> } | null };

export default async function Tips({ searchParams }: { searchParams: Promise<{ status?: string; type?: string; view?: string; error?: string }> }) {
  const sp = await searchParams;
  const { db, permissions } = await requireNewsroom();
  const manager = permissions.has("tips.manage");
  const view = !manager || sp.view === "mine" ? "mine" : "inbox";

  if (view === "mine") {
    const { data } = await db.rpc("my_assigned_tips");
    const tips = (data ?? []) as { id: string; reference_code: string; title: string; details: string; tip_type: string; status: string; location_text: string | null;
      district: Record<string, string> | null; is_confidential: boolean; contact: string | null; assignment_id: string | null; created_at: string }[];
    return (
      <>
        <PageTitle action={manager ? <Link href="/newsroom/tips" className="text-sm underline">← Tips inbox</Link> : undefined}>Tips assigned to me</PageTitle>
        <div className="space-y-4">
          {tips.map((t) => (
            <article key={t.id} className="rounded-lg bg-white p-5 shadow-sm">
              <p className="text-xs font-bold uppercase text-red">{typeLabel[t.tip_type]} · <span className="font-mono">{t.reference_code}</span> · {ist(t.created_at)}</p>
              <h2 className="mt-1 text-lg font-bold">{t.title}</h2>
              <p className="mt-2 whitespace-pre-wrap">{t.details}</p>
              <p className="mt-2 text-sm text-gray-600">{[t.district?.hi, t.location_text].filter(Boolean).join(" · ")}</p>
              <p className="mt-1 text-sm">{t.is_confidential ? <span className="rounded bg-red px-2 py-0.5 text-xs font-bold text-white">CONFIDENTIAL — contact via the tips desk</span> : t.contact && <>Contact: <strong>{t.contact}</strong></>}</p>
              <div className="mt-3 flex gap-3 text-sm">
                {t.assignment_id && <Link href="/newsroom/assignments?view=mine" className="font-bold text-red underline">Open assignment</Link>}
                <Link href="/newsroom/file" className="font-bold underline">File story</Link>
              </div>
            </article>
          ))}
          {!tips.length && <p className="rounded-lg bg-white p-8 text-center text-gray-500">No tips assigned to you.</p>}
        </div>
      </>
    );
  }

  const status = sp.status ?? "new";
  let q = db.from("news_tips").select("*, district:geographic_locations(names)").eq("status", status);
  if (sp.type) q = q.eq("tip_type", sp.type);
  const [{ data }, { data: staff }] = await Promise.all([
    q.order("created_at", { ascending: false }).limit(100),
    db.from("profiles").select("id,full_name,display_name,role").eq("is_active", true).neq("role", "reader").order("full_name"),
  ]);
  const tips = (data ?? []) as Tip[];
  const people = staff ?? [];
  const name = (id: string | null) => { const p = people.find((x) => x.id === id); return p ? (p.display_name || p.full_name) : null; };
  const sel = "rounded border-2 px-2 py-1.5 text-sm";
  return (
    <>
      <PageTitle action={<Link href="?view=mine" className="text-sm underline">Assigned to me</Link>}>News tips</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      <nav className="mb-2 flex flex-wrap gap-2 text-sm">
        {STATUSES.map((s) => <Link key={s} href={`?status=${s}${sp.type ? `&type=${sp.type}` : ""}`} className={`rounded-full px-4 py-1.5 font-bold ${s === status ? "bg-ink text-white" : "bg-white"}`}>{s}</Link>)}
      </nav>
      <nav className="mb-4 flex flex-wrap gap-2 text-xs">
        <Link href={`?status=${status}`} className={`rounded px-3 py-1 ${!sp.type ? "bg-red text-white" : "bg-white"}`}>All types</Link>
        {TIP_TYPES.map(([k, l]) => <Link key={k} href={`?status=${status}&type=${k}`} className={`rounded px-3 py-1 ${sp.type === k ? "bg-red text-white" : "bg-white"}`}>{l}</Link>)}
      </nav>
      <div className="space-y-4">
        {tips.map((tip) => (
          <article key={tip.id} className={`rounded-lg bg-white p-5 shadow-sm ${tip.priority === "urgent" ? "border-s-4 border-red" : ""}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div><p className="text-xs font-bold uppercase text-red">{typeLabel[tip.tip_type]}{tip.priority !== "normal" && ` · ${tip.priority}`}</p><h2 className="text-lg font-bold">{tip.title}</h2></div>
              <span className="font-mono text-xs text-gray-500">{tip.reference_code} · {ist(tip.created_at)}</span>
            </div>
            <p className="mt-2 whitespace-pre-wrap">{tip.details}</p>
            <p className="mt-2 text-sm text-gray-600">{[tip.district?.names?.hi, tip.location_text, tip.language_code].filter(Boolean).join(" · ")}</p>
            <p className="mt-1 text-sm">
              {tip.is_confidential && <span className="me-2 rounded bg-red px-2 py-0.5 text-xs font-bold text-white">CONFIDENTIAL — do not publish identity</span>}
              {tip.name && <>From: <strong>{tip.name}</strong> </>}{tip.contact && <span className="font-mono">{tip.contact}</span>}
              {tip.assigned_to && <span className="ms-2 text-gray-600">→ {name(tip.assigned_to)}</span>}
            </p>
            <form action={updateTip} className="mt-3 flex flex-wrap gap-2">
              <input type="hidden" name="id" value={tip.id} />
              <select name="status" defaultValue={tip.status} className={sel}>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
              <select name="priority" defaultValue={tip.priority} className={sel}><option value="normal">normal</option><option value="high">high</option><option value="urgent">urgent</option></select>
              <select name="assigned_to" defaultValue={tip.assigned_to ?? ""} className={sel}><option value="">Unassigned</option>{people.map((p) => <option key={p.id} value={p.id}>{p.display_name || p.full_name} ({p.role})</option>)}</select>
              <input name="internal_notes" defaultValue={tip.internal_notes ?? ""} placeholder="Internal notes (never public)" className="min-w-48 flex-1 rounded border-2 px-2 py-1.5 text-sm" />
              <button className="rounded-full bg-ink px-4 text-sm font-bold text-white">Update</button>
            </form>
            {!tip.assignment_id && permissions.has("articles.review") ? (
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-bold text-red">Turn into an assignment →</summary>
                <form action={convertTip} className="mt-2 flex flex-wrap gap-2 rounded bg-soft p-3">
                  <input type="hidden" name="id" value={tip.id} />
                  <select name="assignee" required defaultValue={tip.assigned_to ?? ""} className={sel}><option value="">Assign to…</option>{people.map((p) => <option key={p.id} value={p.id}>{p.display_name || p.full_name}</option>)}</select>
                  <input type="datetime-local" name="deadline" className={sel} aria-label="Deadline (IST)" />
                  <select name="priority" defaultValue={tip.priority} className={sel}><option value="normal">normal</option><option value="high">high</option><option value="urgent">urgent</option></select>
                  <button className="rounded-full bg-red px-4 text-sm font-bold text-white">Create assignment</button>
                  <p className="w-full text-xs text-gray-500">{tip.is_confidential ? "The tipster's identity is NOT copied into the assignment." : "The tipster's contact is copied into the brief."}</p>
                </form>
              </details>
            ) : tip.assignment_id && <p className="mt-2 text-sm"><Link href="/newsroom/assignments" className="font-bold text-red underline">Assignment created</Link></p>}
          </article>
        ))}
        {!tips.length && <p className="rounded-lg bg-white p-8 text-center text-gray-500">No tips with status “{status}”.</p>}
      </div>
    </>
  );
}
