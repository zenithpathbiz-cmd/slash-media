import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { ACCOUNT_TYPES, ACTIVITY_KINDS, CAMPAIGN_STATUS, DOC_STATUS, GST_STATES, label, DOC_TYPES, rupees, ist, istDateTime } from "@/lib/commerce";
import { addActivity, addContact, replyTicket, updateAccount } from "../../actions";

export default async function AccountPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const { db } = await requireNewsroom("crm.manage");
  const [{ data: a }, { data: contacts }, { data: campaigns }, { data: docs }, { data: tickets }, { data: users }, { data: staff }, { data: acts }] = await Promise.all([
    db.from("crm_accounts").select("*").eq("id", id).maybeSingle(),
    db.from("crm_contacts").select("*").eq("account_id", id).order("is_primary", { ascending: false }),
    db.from("ad_campaigns").select("id,name,status,start_at,end_at").eq("account_id", id).order("start_at", { ascending: false }),
    db.from("invoices").select("id,number,doc_type,status,total_paise,paid_paise,issue_date,due_date").eq("account_id", id).order("issue_date", { ascending: false }),
    db.from("support_tickets").select("id,subject,category,status,created_at,messages:ticket_messages(id,body,is_staff,created_at)").eq("account_id", id).order("updated_at", { ascending: false }),
    db.from("account_users").select("role,user:profiles(email,full_name)").eq("account_id", id),
    db.from("profiles").select("id,display_name,full_name").eq("is_active", true).not("role", "in", "(reader,advertiser)").order("full_name"),
    db.from("crm_activities").select("id,kind,body,created_at").eq("account_id", id).is("lead_id", null).order("created_at", { ascending: false }).limit(30),
  ]);
  if (!a) notFound();
  const outstanding = (docs ?? []).filter((d) => d.doc_type === "tax_invoice" && !["draft", "cancelled"].includes(d.status)).reduce((t, d) => t + d.total_paise - d.paid_paise, 0);
  const f = "mt-1 w-full rounded border-2 px-2 py-2 text-sm";
  const badge = (tone: string, t: string) => <span className={`rounded px-2 py-0.5 text-xs font-bold ${tone}`}>{t.replace("_", " ")}</span>;
  return (
    <>
      <PageTitle action={<Link href="/newsroom/crm?tab=accounts" className="text-sm underline">← Clients</Link>}>{a.name}</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[["Outstanding", rupees(outstanding)], ["Campaigns", campaigns?.length ?? 0], ["Documents", docs?.length ?? 0], ["Open tickets", (tickets ?? []).filter((t) => !["resolved", "closed"].includes(t.status)).length]].map(([l, v]) => (
          <div key={l as string} className="rounded-lg bg-white p-4 shadow-sm"><p className="text-xl font-black">{v}</p><p className="text-xs text-gray-600">{l}</p></div>))}
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <form action={updateAccount} className="grid gap-3 rounded-lg bg-white p-5 shadow-sm sm:grid-cols-2">
          <h2 className="font-black uppercase sm:col-span-2">Client profile & billing</h2>
          <input type="hidden" name="id" value={a.id} />
          <label className="text-sm font-semibold sm:col-span-2">Name<input name="name" defaultValue={a.name} required className={f} /></label>
          <label className="text-sm font-semibold">Type<select name="account_type" defaultValue={a.account_type} className={f}>{ACCOUNT_TYPES.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select></label>
          <label className="text-sm font-semibold">Account manager<select name="account_manager" defaultValue={a.account_manager ?? ""} className={f}><option value="">—</option>{(staff ?? []).map((p) => <option key={p.id} value={p.id}>{p.display_name || p.full_name}</option>)}</select></label>
          <label className="text-sm font-semibold">GSTIN<input name="gstin" defaultValue={a.gstin ?? ""} maxLength={15} className={`${f} font-mono uppercase`} /></label>
          <label className="text-sm font-semibold">PAN<input name="pan" defaultValue={a.pan ?? ""} maxLength={10} className={`${f} font-mono uppercase`} /></label>
          <label className="text-sm font-semibold">State (place of supply)<select name="state_code" defaultValue={a.state_code ?? ""} className={f}><option value="">—</option>{GST_STATES.map(([c, n]) => <option key={c} value={c}>{c} · {n}</option>)}</select></label>
          <label className="text-sm font-semibold">Phone<input name="phone" defaultValue={a.phone ?? ""} className={f} /></label>
          <label className="text-sm font-semibold">Email<input name="email" type="email" defaultValue={a.email ?? ""} className={f} /></label>
          <label className="text-sm font-semibold">Website<input name="website" defaultValue={a.website ?? ""} className={f} /></label>
          <label className="text-sm font-semibold sm:col-span-2">Billing address<textarea name="billing_address" rows={2} defaultValue={a.billing_address ?? ""} className={f} /></label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="consent_email" defaultChecked={a.consent_email} className="accent-red" /> Agreed to marketing email</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="consent_whatsapp" defaultChecked={a.consent_whatsapp} className="accent-red" /> Agreed to WhatsApp updates</label>
          {a.unsubscribed_at && <p className="text-xs text-red sm:col-span-2">Unsubscribed {ist(a.unsubscribed_at)} — do not send marketing.</p>}
          <label className="text-sm font-semibold sm:col-span-2">Internal notes<textarea name="notes" rows={2} defaultValue={a.notes ?? ""} className={f} /></label>
          <button className="rounded-full bg-ink px-5 py-2 font-bold text-white sm:col-span-2">Save</button>
        </form>
        <div className="space-y-4">
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-2 font-black uppercase">Contact persons</h2>
            <ul className="divide-y text-sm">{(contacts ?? []).map((c) => <li key={c.id} className="py-2"><strong>{c.name}</strong>{c.designation && ` · ${c.designation}`}<br />{c.phone && <a href={`tel:${c.phone}`} className="underline">{c.phone}</a>} {c.email}{(c.consent_whatsapp || c.consent_email) && <span className="ms-2 text-xs text-emerald-700">consent: {[c.consent_email && "email", c.consent_whatsapp && "WhatsApp"].filter(Boolean).join(", ")}</span>}</li>)}</ul>
            <details className="mt-2"><summary className="cursor-pointer text-sm font-bold text-red">+ Add contact</summary>
              <form action={addContact} className="mt-2 grid gap-2 sm:grid-cols-2"><input type="hidden" name="account_id" value={a.id} />
                <input name="name" required placeholder="Name" className={f} /><input name="designation" placeholder="Designation" className={f} />
                <input name="phone" placeholder="Phone" className={f} /><input name="email" type="email" placeholder="Email" className={f} />
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="consent_email" /> Email consent</label><label className="flex items-center gap-2 text-xs"><input type="checkbox" name="consent_whatsapp" /> WhatsApp consent</label>
                <button className="rounded-full bg-red py-2 text-sm font-bold text-white sm:col-span-2">Add</button></form></details>
            {!!users?.length && <p className="mt-3 text-xs text-gray-600">Portal logins: {users.map((u) => (u.user as unknown as { email: string }).email).join(", ")}</p>}
          </section>
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-2 flex justify-between font-black uppercase">Campaigns <Link href={`/newsroom/ads?new=${a.id}`} className="text-sm normal-case text-red underline">+ New</Link></h2>
            <ul className="space-y-1 text-sm">{(campaigns ?? []).map((c) => <li key={c.id} className="flex justify-between gap-2"><Link href={`/newsroom/ads/${c.id}`} className="underline">{c.name}</Link><span>{badge(CAMPAIGN_STATUS[c.status], c.status)} {ist(c.start_at)}–{ist(c.end_at)}</span></li>)}</ul>
          </section>
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-2 flex justify-between font-black uppercase">Quotations & invoices <Link href={`/newsroom/finance/invoices?new=${a.id}`} className="text-sm normal-case text-red underline">+ New</Link></h2>
            <ul className="space-y-1 text-sm">{(docs ?? []).map((d) => <li key={d.id} className="flex justify-between gap-2"><Link href={`/newsroom/finance/invoices/${d.id}`} className="underline">{d.number} <span className="text-gray-500">({label(DOC_TYPES, d.doc_type)})</span></Link><span>{rupees(d.total_paise)} {badge(DOC_STATUS[d.status], d.status)}</span></li>)}</ul>
          </section>
        </div>
      </div>
      <section className="mt-6 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="mb-3 font-black uppercase">Support tickets</h2>
        {(tickets ?? []).map((t) => (
          <details key={t.id} className="mb-3 rounded border p-3" open={t.status === "open"}>
            <summary className="cursor-pointer font-bold">{t.subject} <span className="text-xs font-normal text-gray-500">· {t.category} · {t.status.replace("_", " ")} · {ist(t.created_at)}</span></summary>
            <ul className="mt-2 space-y-2 text-sm">{((t.messages ?? []) as { id: string; body: string; is_staff: boolean; created_at: string }[]).sort((x, y) => x.created_at.localeCompare(y.created_at)).map((m) => (
              <li key={m.id} className={`rounded p-2 ${m.is_staff ? "ms-8 bg-soft" : "me-8 bg-amber-50"}`}><p className="text-xs text-gray-500">{m.is_staff ? "SLASH" : "Client"} · {istDateTime(m.created_at)}</p><p className="whitespace-pre-wrap">{m.body}</p></li>))}</ul>
            <form action={replyTicket} className="mt-2 flex flex-wrap gap-2"><input type="hidden" name="ticket_id" value={t.id} /><input type="hidden" name="account_id" value={a.id} />
              <input name="body" required placeholder="Reply to client" className="min-w-48 flex-1 rounded border-2 px-2 py-1.5 text-sm" />
              <select name="status" defaultValue="" className="rounded border-2 px-2 text-sm"><option value="">Keep status</option><option value="resolved">Mark resolved</option><option value="closed">Close</option></select>
              <button className="rounded-full bg-ink px-4 text-sm font-bold text-white">Send</button></form>
          </details>))}
        {!tickets?.length && <p className="text-sm text-gray-500">No tickets.</p>}
      </section>
      <section className="mt-6 rounded-lg bg-white p-5 shadow-sm">
        <h2 className="mb-2 font-black uppercase">Account notes & communication</h2>
        <form action={addActivity} className="flex flex-wrap gap-2"><input type="hidden" name="account_id" value={a.id} />
          <select name="kind" className="rounded border-2 px-2 text-sm">{ACTIVITY_KINDS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}</select>
          <input name="body" required placeholder="Log a call, WhatsApp or meeting" className="min-w-48 flex-1 rounded border-2 px-2 py-1.5 text-sm" />
          <button className="rounded-full bg-red px-4 text-sm font-bold text-white">Add</button></form>
        <ul className="mt-3 space-y-2 text-sm">{(acts ?? []).map((x) => <li key={x.id} className="border-s-4 border-red ps-3"><span className="text-xs text-gray-500">{x.kind} · {istDateTime(x.created_at)}</span><p>{x.body}</p></li>)}</ul>
      </section>
    </>
  );
}
