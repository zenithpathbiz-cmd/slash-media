import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";

const LABELS: Record<string, string> = {
  "article.created": "Story created", "article.status_changed": "Story moved", "profile.access_changed": "User access changed",
  "permission.granted": "Permission granted", "permission.revoked": "Permission removed",
};

export default async function Audit({ searchParams }: { searchParams: Promise<{ action?: string; page?: string }> }) {
  const { action, page = "1" } = await searchParams;
  const { db } = await requireNewsroom("audit.view");
  const pageNo = Math.max(1, Number(page) || 1);
  const size = 50;
  let q = db.from("audit_logs").select("id,actor_id,action,entity,entity_id,details,created_at", { count: "exact" })
    .order("created_at", { ascending: false }).range((pageNo - 1) * size, pageNo * size - 1);
  if (action) q = q.eq("action", action);
  const { data: rows, count } = await q;
  const ids = [...new Set((rows ?? []).map((r) => r.actor_id).filter(Boolean))] as string[];
  const { data: people } = ids.length ? await db.from("profiles").select("id,email,full_name").in("id", ids) : { data: [] };
  const who = (id: string | null) => { const p = (people ?? []).find((x) => x.id === id); return p ? (p.full_name || p.email) : id ? "Unknown user" : "System"; };
  const pages = Math.max(1, Math.ceil((count ?? 0) / size));
  return (
    <>
      <PageTitle>Audit log</PageTitle>
      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        <a href="?" className={`rounded-full px-4 py-1.5 font-bold ${!action ? "bg-ink text-white" : "bg-white"}`}>All</a>
        {Object.entries(LABELS).map(([k, v]) => <a key={k} href={`?action=${k}`} className={`rounded-full px-4 py-1.5 font-bold ${action === k ? "bg-ink text-white" : "bg-white"}`}>{v}</a>)}
      </nav>
      <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500"><tr><th className="p-3">When (IST)</th><th className="p-3">Who</th><th className="p-3">What</th><th className="p-3">Details</th></tr></thead>
          <tbody className="divide-y">
            {(rows ?? []).map((r) => (
              <tr key={r.id}>
                <td className="whitespace-nowrap p-3 text-gray-500">{new Date(r.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</td>
                <td className="p-3">{who(r.actor_id)}</td>
                <td className="p-3 font-semibold">{LABELS[r.action] ?? r.action}{r.entity === "article" && r.entity_id && <a href={`/newsroom/articles/${r.entity_id}`} className="ms-2 text-xs font-normal text-red underline">open</a>}</td>
                <td className="p-3 font-mono text-xs text-gray-600">{Object.entries(r.details as Record<string, unknown>).map(([k, v]) => `${k}: ${String(v)}`).join(" · ")}{r.entity === "role" && ` · role: ${r.entity_id}`}</td>
              </tr>
            ))}
            {!rows?.length && <tr><td colSpan={4} className="p-8 text-center text-gray-500">No entries yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav className="mt-4 flex items-center gap-3 text-sm">
          {pageNo > 1 && <a className="underline" href={`?${action ? `action=${action}&` : ""}page=${pageNo - 1}`}>← Newer</a>}
          <span>Page {pageNo} of {pages}</span>
          {pageNo < pages && <a className="underline" href={`?${action ? `action=${action}&` : ""}page=${pageNo + 1}`}>Older →</a>}
        </nav>
      )}
    </>
  );
}
