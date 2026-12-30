import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { ACTIVITY_KINDS, ACCOUNT_TYPES, label, MODULES, SOURCES, STAGES, istDateTime, rupees } from "@/lib/commerce";
import { addActivity, createAccount, quoteFromLead, updateLead } from "../../actions";

const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 5.5 * 3600e3).toISOString().slice(0, 16) : "");

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; lost?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { db, permissions } = await requireNewsroom("crm.manage");
  const [{ data: l }, { data: acts }, { data: accounts }, { data: staff }, { data: docs }] = await Promise.all([
    db.from("crm_leads").select("*, account:crm_accounts(id,name)").eq("id", id).maybeSingle(),
    db.from("crm_activities").select("id,kind,body,created_at,by:profiles!crm_activities_created_by_fkey(display_name,full_name)").eq("lead_id", id).order("created_at", { ascending: false }).limit(100),
    db.from("crm_accounts").select("id,name").order("name").limit(500),
    db.from("profiles").select("id,display_name,full_name").eq("is_active", true).not("role", "in", "(reader,advertiser)").order("full_name"),
    db.from("invoices").select("id,number,doc_type,status,total_paise").eq("lead_id", id).order("created_at", { ascending: false }),
  ]);
  if (!l) notFound();
  const f = "mt-1 w-full rounded border-2 px-2 py-2 text-sm";
  return (
    <>
      <PageTitle action={<Link href="/newsroom/crm" className="text-sm underline">← Pipeline</Link>}>{l.title}</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      {sp.lost && <p className="mb-4 rounded bg-amber-50 p-3 text-sm">To mark this lead lost, choose <strong>Lost</strong> below and write the reason.</p>}
      <div className="grid gap-6 lg:grid-cols-3">
        <form action={updateLead} className="grid gap-3 rounded-lg bg-white p-5 shadow-sm sm:grid-cols-2 lg:col-span-2">
          <input type="hidden" name="id" value={l.id} />
          <label className="text-sm font-semibold sm:col-span-2">Title<input name="title" defaultValue={l.title} required className={f} /></label>
          <label className="text-sm font-semibold">Stage<select name="stage" defaultValue={sp.lost ? "lost" : l.stage} className={f}>{STAGES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
          <label className="text-sm font-semibold">Deal value (₹)<input name="value" defaultValue={(l.value_paise / 100).toString()} inputMode="decimal" className={f} /></label>
          <label className="text-sm font-semibold">Type<select name="module" defaultValue={l.module} className={f}>{MODULES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
          <label className="text-sm font-semibold">Source<select name="source" defaultValue={l.source} className={f}>{SOURCES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
          <label className="text-sm font-semibold">Client account<select name="account_id" defaultValue={l.account_id ?? ""} className={f}><option value="">—</option>{(accounts ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
          <label className="text-sm font-semibold">Sales executive<select name="owner_id" defaultValue={l.owner_id ?? ""} className={f}><option value="">—</option>{(staff ?? []).map((p) => <option key={p.id} value={p.id}>{p.display_name || p.full_name}</option>)}</select></label>
          <label className="text-sm font-semibold">Contact<input name="contact_name" defaultValue={l.contact_name ?? ""} className={f} /></label>
          <label className="text-sm font-semibold">Phone<input name="contact_phone" defaultValue={l.contact_phone ?? ""} className={f} /></label>
          <label className="text-sm font-semibold">Email<input name="contact_email" type="email" defaultValue={l.contact_email ?? ""} className={f} /></label>
          <label className="text-sm font-semibold">Next follow-up (IST)<input type="datetime-local" name="next_follow_up_at" defaultValue={toLocal(l.next_follow_up_at)} className={f} /></label>
          <label className="text-sm font-semibold sm:col-span-2">Lost reason (required if lost)<input name="lost_reason" defaultValue={l.lost_reason ?? ""} className={f} /></label>
          <label className="text-sm font-semibold sm:col-span-2">Notes<textarea name="notes" rows={3} defaultValue={l.notes ?? ""} className={f} /></label>
          <button className="rounded-full bg-ink px-5 py-2 font-bold text-white sm:col-span-2">Save lead</button>
        </form>
        <div className="space-y-4">
          <section className="rounded-lg bg-white p-5 text-sm shadow-sm">
            <p><strong>Stage:</strong> {label(STAGES, l.stage)} · <strong>Value:</strong> {rupees(l.value_paise)}</p>
            {l.account ? <p className="mt-1"><strong>Client:</strong> <Link href={`/newsroom/crm/accounts/${(l.account as { id: string }).id}`} className="text-red underline">{(l.account as { name: string }).name}</Link></p> : (
              <details className="mt-2"><summary className="cursor-pointer font-bold text-red">Create client account from this lead</summary>
                <form action={createAccount} className="mt-2 space-y-2">
                  <input type="hidden" name="lead_id" value={l.id} />
                  <input name="name" required defaultValue={l.contact_name ?? ""} placeholder="Business name" className={f} />
                  <select name="account_type" className={f}>{ACCOUNT_TYPES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
                  <input name="phone" defaultValue={l.contact_phone ?? ""} placeholder="Phone" className={f} />
                  <input name="email" type="email" defaultValue={l.contact_email ?? ""} placeholder="Email" className={f} />
                  <button className="w-full rounded-full bg-red py-2 font-bold text-white">Create client</button>
                </form></details>)}
            {permissions.has("finance.manage") && (
              <form action={quoteFromLead} className="mt-3"><input type="hidden" name="lead_id" value={l.id} /><button className="w-full rounded-full border-2 border-ink py-2 font-bold">Create quotation</button></form>
            )}
            {!!docs?.length && <ul className="mt-3 space-y-1">{docs.map((d) => <li key={d.id}><Link href={`/newsroom/finance/invoices/${d.id}`} className="underline">{d.number}</Link> · {d.status} · {rupees(d.total_paise)}</li>)}</ul>}
          </section>
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-2 font-black uppercase">Conversation log</h2>
            <form action={addActivity} className="space-y-2">
              <input type="hidden" name="lead_id" value={l.id} />{l.account_id && <input type="hidden" name="account_id" value={l.account_id} />}
              <select name="kind" className={f}>{ACTIVITY_KINDS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
              <textarea name="body" required rows={2} placeholder="What was discussed? (call, WhatsApp, meeting…)" className={f} />
              <label className="block text-xs text-gray-600">Set next follow-up<input type="datetime-local" name="next_follow_up_at" className={f} /></label>
              <button className="w-full rounded-full bg-red py-2 text-sm font-bold text-white">Add to log</button>
            </form>
            <ul className="mt-4 space-y-3 text-sm">{(acts ?? []).map((a) => {
              const by = a.by as unknown as { display_name: string | null; full_name: string | null } | null;
              return <li key={a.id} className="border-s-4 border-red ps-3"><p className="text-xs text-gray-500">{label(ACTIVITY_KINDS, a.kind) === a.kind ? a.kind.replace("_", " ") : label(ACTIVITY_KINDS, a.kind)} · {by?.display_name || by?.full_name || "system"} · {istDateTime(a.created_at)}</p><p className="whitespace-pre-wrap">{a.body}</p></li>;
            })}</ul>
          </section>
        </div>
      </div>
    </>
  );
}
