import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { nowMs } from "@/lib/time";

const STATUS = ["open", "accepted", "in_progress", "filed", "done", "cancelled"] as const;
const PRI: Record<string, string> = { urgent: "bg-red text-white", high: "bg-amber-100 text-amber-800", normal: "bg-gray-100 text-gray-700" };
const ist = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

async function createAssignment(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("articles.review");
  const deadline = String(form.get("deadline") ?? "");
  const { error } = await db.from("editorial_assignments").insert({
    title: String(form.get("title")).trim(), brief: String(form.get("brief") ?? "").trim() || null,
    assigned_to: String(form.get("assigned_to") ?? "") || null, language_code: String(form.get("language_code") ?? "") || null,
    location_id: String(form.get("location_id") ?? "") || null, priority: String(form.get("priority") ?? "normal"),
    deadline: deadline ? new Date(`${deadline}:00+05:30`).toISOString() : null,
  });
  revalidatePath("/newsroom/assignments");
  if (error) redirect(`/newsroom/assignments?error=${encodeURIComponent(error.message)}`);
}

async function setStatus(form: FormData) {
  "use server";
  const { db } = await requireNewsroom();
  const { error } = await db.from("editorial_assignments").update({ status: String(form.get("status")) }).eq("id", String(form.get("id")));
  revalidatePath("/newsroom/assignments");
  if (error) redirect(`/newsroom/assignments?error=${encodeURIComponent(error.message)}`);
}

async function startStory(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("articles.create");
  const id = String(form.get("id"));
  const { data: a } = await db.from("editorial_assignments").select("title,brief,language_code,location_id,category_id,article_id").eq("id", id).single();
  if (!a) redirect("/newsroom/assignments?error=Assignment+not+found");
  if (a.article_id) redirect(`/newsroom/articles/${a.article_id}`);
  const { data: art, error } = await db.from("articles").insert({
    language_code: a.language_code ?? "hi", slug: `story-${Date.now()}`, headline: a.title, location_id: a.location_id, category_id: a.category_id,
    body: a.brief ? `<!-- Assignment brief: ${a.brief.replace(/-->/g, "")} -->\n\n` : "",
  }).select("id").single();
  if (error) redirect(`/newsroom/assignments?error=${encodeURIComponent(error.message)}`);
  await db.from("editorial_assignments").update({ article_id: art.id, status: "in_progress" }).eq("id", id);
  redirect(`/newsroom/articles/${art.id}`);
}

export default async function Assignments({ searchParams }: { searchParams: Promise<{ view?: string; error?: string }> }) {
  const { view = "active", error } = await searchParams;
  const { db, uid, permissions } = await requireNewsroom();
  const editor = permissions.has("articles.review");
  let q = db.from("editorial_assignments").select("*, assignee:profiles!editorial_assignments_assigned_to_fkey(full_name,display_name,email)")
    .order("deadline", { ascending: true, nullsFirst: false }).limit(200);
  if (view === "mine") q = q.eq("assigned_to", uid);
  if (view === "active" || view === "mine") q = q.not("status", "in", "(done,cancelled)");
  const [{ data: rows }, staff, { data: langs }, { data: dists }] = await Promise.all([
    q,
    editor ? db.from("profiles").select("id,full_name,display_name,email,role").neq("role", "reader").eq("is_active", true).order("full_name") : Promise.resolve({ data: [] as { id: string; full_name: string | null; display_name: string | null; email: string | null; role: string }[] }),
    db.from("languages").select("code,native_name").order("sort_order"),
    db.from("geographic_locations").select("id,names").eq("level", "district").order("sort_order"),
  ]);
  const now = nowMs();
  const f = "rounded border-2 border-gray-200 px-2 py-1.5 text-sm";
  return (
    <>
      <PageTitle>Assignment desk</PageTitle>
      {error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{error}</p>}
      <nav className="mb-4 flex gap-2 text-sm">
        {[["active", "Active"], ["mine", "Assigned to me"], ["all", "All"]].map(([v, l]) => <Link key={v} href={`?view=${v}`} className={`rounded-full px-4 py-1.5 font-bold ${view === v ? "bg-ink text-white" : "bg-white"}`}>{l}</Link>)}
      </nav>
      {editor && (
        <details className="mb-6 rounded-lg bg-white p-4 shadow-sm">
          <summary className="cursor-pointer font-bold">+ New assignment</summary>
          <form action={createAssignment} className="mt-3 grid gap-2 md:grid-cols-3">
            <label className="text-sm md:col-span-3">What to cover<input name="title" required minLength={3} className={`${f} w-full`} placeholder="e.g. Flood relief camp at Bagaha" /></label>
            <label className="text-sm md:col-span-3">Brief / angle<textarea name="brief" rows={2} className={`${f} w-full`} placeholder="Who to talk to, what to check, photos needed…" /></label>
            <label className="text-sm">Reporter<select name="assigned_to" className={`${f} w-full`}><option value="">Unassigned</option>{(staff.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.display_name || p.full_name || p.email} ({p.role})</option>)}</select></label>
            <label className="text-sm">Language<select name="language_code" className={`${f} w-full`}><option value="">Any</option>{(langs ?? []).map((l) => <option key={l.code} value={l.code}>{l.native_name}</option>)}</select></label>
            <label className="text-sm">District<select name="location_id" className={`${f} w-full`}><option value="">—</option>{(dists ?? []).map((d) => <option key={d.id} value={d.id}>{d.names.hi} / {d.names.en}</option>)}</select></label>
            <label className="text-sm">Deadline (IST)<input type="datetime-local" name="deadline" className={`${f} w-full`} /></label>
            <label className="text-sm">Priority<select name="priority" className={`${f} w-full`}><option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option></select></label>
            <div className="flex items-end"><button className="rounded-full bg-red px-5 py-2 font-bold text-white">Assign</button></div>
          </form>
        </details>
      )}
      <div className="space-y-2">
        {(rows ?? []).map((a) => {
          const overdue = a.deadline && new Date(a.deadline).getTime() < now && !["filed", "done", "cancelled"].includes(a.status);
          const assignee = a.assignee as { full_name: string | null; display_name: string | null; email: string | null } | null;
          return (
            <div key={a.id} className={`rounded-lg bg-white p-4 shadow-sm ${overdue ? "border-s-4 border-red" : ""}`}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-bold"><span className={`me-2 rounded px-1.5 py-0.5 text-xs ${PRI[a.priority]}`}>{a.priority}</span>{a.title}</p>
                  {a.brief && <p className="mt-1 text-sm text-gray-600">{a.brief}</p>}
                  <p className="mt-1 text-xs text-gray-500">
                    {assignee ? (assignee.display_name || assignee.full_name || assignee.email) : "Unassigned"}
                    {a.language_code && ` · ${a.language_code}`}
                    {a.deadline && <> · <span className={overdue ? "font-bold text-red" : ""}>due {ist(a.deadline)}{overdue && " (overdue)"}</span></>}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {a.article_id ? <Link href={`/newsroom/articles/${a.article_id}`} className="text-sm font-bold text-red underline">Open story</Link>
                    : (a.assigned_to === uid || editor) && <form action={startStory}><input type="hidden" name="id" value={a.id} /><button className="rounded-full bg-red px-3 py-1.5 text-sm font-bold text-white">Start story</button></form>}
                  {(a.assigned_to === uid || editor) && (
                    <form action={setStatus} className="flex gap-1">
                      <input type="hidden" name="id" value={a.id} />
                      <select name="status" defaultValue={a.status} className={f}>{STATUS.filter((s) => editor || s !== "done").map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}</select>
                      <button className="rounded-full bg-ink px-3 text-sm font-bold text-white">Set</button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          );
        })}
        {!rows?.length && <p className="rounded-lg bg-white p-8 text-center text-gray-500">No assignments here.</p>}
      </div>
    </>
  );
}
