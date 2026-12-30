import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { ACCOUNT_TYPES, label, MODULES, rupees, SOURCES, STAGES, ist, istDateTime } from "@/lib/commerce";
import { nowMs } from "@/lib/time";
import { createAccount, createLead, moveLead } from "./actions";

type Lead = { id: string; title: string; stage: string; module: string; value_paise: number; next_follow_up_at: string | null; contact_name: string | null;
  owner: { display_name: string | null; full_name: string | null } | null; account: { name: string } | null; updated_at: string };

export default async function Crm({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; error?: string; mine?: string }> }) {
  const sp = await searchParams;
  const { db, uid } = await requireNewsroom("crm.manage");
  const tab = sp.tab ?? "pipeline";
  let lq = db.from("crm_leads").select("id,title,stage,module,value_paise,next_follow_up_at,contact_name,updated_at,owner:profiles!crm_leads_owner_id_fkey(display_name,full_name),account:crm_accounts(name)").order("updated_at", { ascending: false }).limit(500);
  if (sp.mine) lq = lq.eq("owner_id", uid);
  let aq = db.from("crm_accounts").select("id,name,account_type,gstin,phone,email,state_code,is_active,created_at").order("name").limit(300);
  if (sp.q) aq = aq.ilike("name", `%${sp.q}%`);
  const [{ data: leadsRaw }, { data: accounts }, { data: staff }] = await Promise.all([
    lq, tab === "accounts" || tab === "pipeline" ? aq : Promise.resolve({ data: [] }),
    db.from("profiles").select("id,display_name,full_name,role").eq("is_active", true).not("role", "in", "(reader,advertiser)").order("full_name"),
  ]);
  const leads = (leadsRaw ?? []) as unknown as Lead[];
  const now = nowMs();
  const open = leads.filter((l) => !["won", "lost"].includes(l.stage));
  const due = open.filter((l) => l.next_follow_up_at && new Date(l.next_follow_up_at).getTime() <= now + 864e5).sort((a, b) => a.next_follow_up_at!.localeCompare(b.next_follow_up_at!));
  const pipeline = open.reduce((t, l) => t + Number(l.value_paise), 0);
  const won = leads.filter((l) => l.stage === "won").reduce((t, l) => t + Number(l.value_paise), 0);
  const conv = leads.filter((l) => ["won", "lost"].includes(l.stage)).length;
  const rate = conv ? Math.round((leads.filter((l) => l.stage === "won").length / conv) * 100) : 0;
  const pill = (t: string) => `rounded-full px-4 py-1.5 text-sm font-bold ${tab === t ? "bg-ink text-white" : "bg-white"}`;
  const f = "w-full rounded border-2 px-2 py-2 text-sm";
  const who = (o: Lead["owner"]) => o?.display_name || o?.full_name || "—";

  return (
    <>
      <PageTitle>CRM</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Open pipeline", rupees(pipeline)], ["Won (all time)", rupees(won)], ["Win rate", `${rate}%`], ["Follow-ups due", due.length]].map(([l, v]) => (
          <div key={l as string} className="rounded-lg border-b-4 border-red bg-white p-4 shadow-sm"><p className="text-2xl font-black">{v}</p><p className="text-xs text-gray-600">{l}</p></div>
        ))}
      </div>
      <nav className="mb-4 flex flex-wrap gap-2">
        <Link href="?tab=pipeline" className={pill("pipeline")}>Pipeline</Link>
        <Link href="?tab=followups" className={pill("followups")}>Follow-ups ({due.length})</Link>
        <Link href="?tab=accounts" className={pill("accounts")}>Clients</Link>
        <Link href={`?tab=${tab}${sp.mine ? "" : "&mine=1"}`} className="ms-auto text-sm underline">{sp.mine ? "Show everyone's" : "Only mine"}</Link>
      </nav>

      {tab === "pipeline" && (
        <>
          <div className="flex gap-3 overflow-x-auto pb-4">
            {STAGES.map(([stage, name]) => {
              const col = leads.filter((l) => l.stage === stage);
              return (
                <section key={stage} className="w-64 shrink-0 rounded-lg bg-white/60 p-2">
                  <h2 className="mb-2 flex justify-between px-1 text-xs font-black uppercase">{name} <span>{col.length} · {rupees(col.reduce((t, l) => t + Number(l.value_paise), 0))}</span></h2>
                  <div className="space-y-2">
                    {col.slice(0, 40).map((l) => (
                      <article key={l.id} className="rounded bg-white p-3 text-sm shadow-sm">
                        <Link href={`/newsroom/crm/leads/${l.id}`} className="font-bold hover:text-red">{l.title}</Link>
                        <p className="text-xs text-gray-600">{l.account?.name ?? l.contact_name ?? "—"} · {rupees(l.value_paise)}</p>
                        <p className="text-xs text-gray-500">{label(MODULES, l.module)} · {who(l.owner)}</p>
                        {l.next_follow_up_at && <p className={`text-xs font-bold ${new Date(l.next_follow_up_at).getTime() < now ? "text-red" : "text-gray-600"}`}>⏰ {istDateTime(l.next_follow_up_at)}</p>}
                        <form action={moveLead} className="mt-2 flex gap-1">
                          <input type="hidden" name="id" value={l.id} />
                          <select name="stage" defaultValue={l.stage} className="flex-1 rounded border px-1 py-1 text-xs">{STAGES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
                          <button className="rounded bg-ink px-2 text-xs font-bold text-white">Move</button>
                        </form>
                      </article>
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
          <details className="mt-4 rounded-lg bg-white p-5 shadow-sm" open={!leads.length}>
            <summary className="cursor-pointer font-black uppercase">+ New lead</summary>
            <form action={createLead} className="mt-4 grid gap-3 md:grid-cols-3">
              <input name="title" required minLength={3} placeholder="What is the opportunity? e.g. Diwali banner campaign" className={`${f} md:col-span-3`} />
              <select name="module" className={f}>{MODULES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
              <select name="source" className={f}>{SOURCES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
              <select name="account_id" className={f} defaultValue=""><option value="">— No client account yet —</option>{(accounts ?? []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select>
              <input name="contact_name" placeholder="Contact person" className={f} />
              <input name="contact_phone" placeholder="Phone / WhatsApp" className={f} />
              <input name="contact_email" type="email" placeholder="Email" className={f} />
              <input name="value" inputMode="decimal" placeholder="Deal value ₹ (optional)" className={f} />
              <select name="owner_id" defaultValue={uid} className={f}>{(staff ?? []).map((p) => <option key={p.id} value={p.id}>{p.display_name || p.full_name}</option>)}</select>
              <label className="text-xs text-gray-600">Next follow-up (IST)<input type="datetime-local" name="next_follow_up_at" className={f} /></label>
              <textarea name="notes" rows={2} placeholder="Notes" className={`${f} md:col-span-3`} />
              <button className="rounded-full bg-red px-5 py-2 font-bold text-white md:col-span-3">Create lead</button>
            </form>
          </details>
        </>
      )}

      {tab === "followups" && (
        <div className="rounded-lg bg-white shadow-sm">
          <ul className="divide-y">{due.map((l) => (
            <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 p-4">
              <div><Link href={`/newsroom/crm/leads/${l.id}`} className="font-bold hover:text-red">{l.title}</Link><p className="text-xs text-gray-600">{l.account?.name ?? l.contact_name} · {label(STAGES, l.stage)} · {who(l.owner)}</p></div>
              <span className={`text-sm font-bold ${new Date(l.next_follow_up_at!).getTime() < now ? "text-red" : ""}`}>{istDateTime(l.next_follow_up_at!)}</span>
            </li>))}
            {!due.length && <li className="p-8 text-center text-gray-500">No follow-ups due in the next 24 hours.</li>}
          </ul>
        </div>
      )}

      {tab === "accounts" && (
        <>
          <form className="mb-3 flex gap-2"><input type="hidden" name="tab" value="accounts" /><input name="q" defaultValue={sp.q} placeholder="Search clients" className="flex-1 rounded border-2 px-3 py-2" /><button className="rounded-full bg-ink px-4 font-bold text-white">Search</button></form>
          <div className="overflow-x-auto rounded-lg bg-white shadow-sm">
            <table className="w-full text-sm"><thead className="bg-soft text-left text-xs uppercase"><tr><th className="p-3">Client</th><th className="p-3">Type</th><th className="p-3">GSTIN</th><th className="p-3">Contact</th><th className="p-3">Since</th></tr></thead>
              <tbody className="divide-y">{(accounts ?? []).map((a) => (
                <tr key={a.id}><td className="p-3"><Link href={`/newsroom/crm/accounts/${a.id}`} className="font-bold hover:text-red">{a.name}</Link></td><td className="p-3">{label(ACCOUNT_TYPES, a.account_type)}</td>
                  <td className="p-3 font-mono text-xs">{a.gstin ?? "—"}</td><td className="p-3">{a.phone ?? a.email ?? "—"}</td><td className="p-3 text-gray-500">{ist(a.created_at)}</td></tr>))}
              </tbody></table>
            {!accounts?.length && <p className="p-8 text-center text-gray-500">No clients yet.</p>}
          </div>
          <details className="mt-4 rounded-lg bg-white p-5 shadow-sm">
            <summary className="cursor-pointer font-black uppercase">+ New client account</summary>
            <form action={createAccount} className="mt-4 grid gap-3 md:grid-cols-3">
              <input name="name" required minLength={2} placeholder="Business / organisation name" className={`${f} md:col-span-2`} />
              <select name="account_type" className={f}>{ACCOUNT_TYPES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
              <input name="phone" placeholder="Phone" className={f} /><input name="email" type="email" placeholder="Email" className={f} /><input name="gstin" placeholder="GSTIN (optional)" className={`${f} uppercase`} />
              <button className="rounded-full bg-red px-5 py-2 font-bold text-white md:col-span-3">Create client</button>
            </form>
          </details>
        </>
      )}
    </>
  );
}
