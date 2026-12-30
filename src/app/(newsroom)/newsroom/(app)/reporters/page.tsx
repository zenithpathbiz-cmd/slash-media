import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { APPLICATION_STATUS, istDate } from "@/lib/reporters";
import { nowMs } from "@/lib/time";
import { renewCard, revokeCard } from "./actions";

const APP_TABS = ["submitted", "needs_info", "approved", "rejected", "draft"];
const CARD_TABS = [["active", "Active"], ["expiring", "Expiring in 30 days"], ["expired", "Expired"], ["renewal", "Renewal requested"], ["revoked", "Revoked"]] as const;

export default async function Reporters({ searchParams }: { searchParams: Promise<{ tab?: string; status?: string; card?: string; error?: string; done?: string }> }) {
  const sp = await searchParams;
  const { db } = await requireNewsroom("reporters.manage");
  const tab = sp.tab === "cards" ? "cards" : "applications";
  const now = nowMs();
  const in30 = new Date(now + 30 * 864e5).toISOString(), nowIso = new Date(now).toISOString();

  const [{ data: counts }, apps, cards] = await Promise.all([
    db.from("reporter_applications").select("status"),
    tab === "applications"
      ? db.from("reporter_applications").select("id,full_name,requested_role,languages,status,submitted_at,updated_at,district:geographic_locations(names)")
          .eq("status", sp.status ?? "submitted").order("submitted_at", { ascending: true, nullsFirst: false }).limit(200)
      : Promise.resolve({ data: null }),
    tab === "cards"
      ? (() => {
          let q = db.from("reporter_id_cards").select("id,card_number,full_name,role_code,expires_at,status,revoked_reason,renewal_requested_at,user_id,district:geographic_locations(names)");
          const c = sp.card ?? "active";
          if (c === "revoked") q = q.eq("status", "revoked");
          else {
            q = q.eq("status", "active");
            if (c === "active") q = q.gte("expires_at", nowIso);
            if (c === "expiring") q = q.gte("expires_at", nowIso).lte("expires_at", in30);
            if (c === "expired") q = q.lt("expires_at", nowIso);
            if (c === "renewal") q = q.not("renewal_requested_at", "is", null);
          }
          return q.order("expires_at").limit(300);
        })()
      : Promise.resolve({ data: null }),
  ]);
  const n: Record<string, number> = {};
  (counts ?? []).forEach((r) => { n[r.status] = (n[r.status] ?? 0) + 1; });
  const pill = (active: boolean) => `rounded-full px-4 py-1.5 text-sm font-bold ${active ? "bg-ink text-white" : "bg-white"}`;
  type Dist = { names: Record<string, string> } | null;

  return (
    <>
      <PageTitle>Reporter network</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      {sp.done && <p role="status" className="mb-4 rounded bg-emerald-50 p-3 text-sm">Decision saved and the applicant has been notified.</p>}
      <nav className="mb-4 flex gap-2">
        <Link href="?tab=applications" className={pill(tab === "applications")}>Applications {n.submitted ? `(${n.submitted})` : ""}</Link>
        <Link href="?tab=cards" className={pill(tab === "cards")}>ID cards</Link>
      </nav>

      {tab === "applications" && (
        <>
          <nav className="mb-4 flex flex-wrap gap-2 text-sm">
            {APP_TABS.map((s) => <Link key={s} href={`?tab=applications&status=${s}`} className={`rounded px-3 py-1 ${(sp.status ?? "submitted") === s ? "bg-red text-white" : "bg-white"}`}>{APPLICATION_STATUS[s].label} ({n[s] ?? 0})</Link>)}
          </nav>
          <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
            <table className="w-full text-sm">
              <thead className="bg-soft text-left text-xs uppercase"><tr><th className="p-3">Applicant</th><th className="p-3">Role</th><th className="p-3">District</th><th className="p-3">Languages</th><th className="p-3">Submitted</th></tr></thead>
              <tbody className="divide-y">
                {(apps.data ?? []).map((a) => (
                  <tr key={a.id}>
                    <td className="p-3"><Link href={`/newsroom/reporters/${a.id}`} className="font-bold hover:text-red">{a.full_name ?? "(no name yet)"}</Link></td>
                    <td className="p-3">{a.requested_role}</td>
                    <td className="p-3">{(a.district as unknown as Dist)?.names?.hi ?? "—"}</td>
                    <td className="p-3">{(a.languages as string[]).join(", ")}</td>
                    <td className="p-3 text-gray-500">{a.submitted_at ? istDate(a.submitted_at) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!apps.data?.length && <p className="p-8 text-center text-gray-500">No applications here.</p>}
          </div>
        </>
      )}

      {tab === "cards" && (
        <>
          <nav className="mb-4 flex flex-wrap gap-2 text-sm">
            {CARD_TABS.map(([k, l]) => <Link key={k} href={`?tab=cards&card=${k}`} className={`rounded px-3 py-1 ${(sp.card ?? "active") === k ? "bg-red text-white" : "bg-white"}`}>{l}</Link>)}
          </nav>
          <div className="space-y-3">
            {(cards.data ?? []).map((c) => {
              const expired = new Date(c.expires_at).getTime() < now;
              return (
                <article key={c.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-white p-4 shadow-sm">
                  <div>
                    <p className="font-bold">{c.full_name} <span className="font-mono text-xs text-gray-500">{c.card_number}</span></p>
                    <p className="text-sm text-gray-600">{c.role_code} · {(c.district as unknown as Dist)?.names?.hi ?? "—"} · {c.status === "revoked" ? `revoked: ${c.revoked_reason}` : `${expired ? "expired" : "valid until"} ${istDate(c.expires_at)}`}
                      {c.renewal_requested_at && <span className="ms-2 rounded bg-amber-100 px-2 text-xs font-bold text-amber-800">renewal requested</span>}</p>
                  </div>
                  {c.status === "active" && (
                    <div className="flex flex-wrap gap-2">
                      <form action={renewCard} className="flex gap-1"><input type="hidden" name="id" value={c.id} />
                        <select name="months" defaultValue="12" className="rounded border-2 px-2 text-sm"><option value="6">6 mo</option><option value="12">12 mo</option><option value="24">24 mo</option></select>
                        <button className="rounded-full bg-ink px-3 py-1.5 text-sm font-bold text-white">Renew</button></form>
                      <form action={revokeCard} className="flex gap-1"><input type="hidden" name="id" value={c.id} />
                        <input name="reason" required placeholder="Reason" className="w-32 rounded border-2 px-2 text-sm" />
                        <button className="rounded-full border-2 border-red px-3 py-1.5 text-sm font-bold text-red">Revoke</button></form>
                    </div>
                  )}
                </article>
              );
            })}
            {!cards.data?.length && <p className="rounded-lg bg-white p-8 text-center text-gray-500">No cards here.</p>}
          </div>
        </>
      )}
    </>
  );
}
