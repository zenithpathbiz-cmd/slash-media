import { PageTitle } from "@/components/newsroom/Shell";
import { requireAdvertiser } from "@/lib/advertiser";
import { istDateTime } from "@/lib/commerce";
import { openTicket, replyTicketClient } from "../../actions";

export default async function Support() {
  const { db, accountId } = await requireAdvertiser();
  const { data } = await db.from("support_tickets").select("id,subject,category,status,created_at,messages:ticket_messages(id,body,is_staff,created_at)").eq("account_id", accountId).order("updated_at", { ascending: false });
  const f = "w-full rounded border-2 px-2 py-2 text-sm";
  return (
    <>
      <PageTitle>Support</PageTitle>
      <form action={openTicket} className="mb-6 grid gap-2 rounded-lg bg-white p-5 shadow-sm sm:grid-cols-3">
        <input name="subject" required minLength={3} placeholder="Subject" className={`${f} sm:col-span-2`} />
        <select name="category" className={f}><option value="general">General</option><option value="campaign">Campaign</option><option value="billing">Billing</option><option value="technical">Technical</option></select>
        <textarea name="body" required rows={3} placeholder="How can we help?" className={`${f} sm:col-span-3`} />
        <button className="rounded-full bg-red py-2 font-bold text-white sm:col-span-3">Send to SLASH</button>
      </form>
      {(data ?? []).map((t) => (
        <details key={t.id} className="mb-3 rounded-lg bg-white p-4 shadow-sm" open={t.status === "waiting_client"}>
          <summary className="cursor-pointer font-bold">{t.subject} <span className="text-xs font-normal text-gray-500">· {t.status === "waiting_client" ? "SLASH replied" : t.status}</span></summary>
          <ul className="mt-2 space-y-2 text-sm">{((t.messages ?? []) as { id: string; body: string; is_staff: boolean; created_at: string }[]).sort((a, b) => a.created_at.localeCompare(b.created_at)).map((m) => (
            <li key={m.id} className={`rounded p-2 ${m.is_staff ? "me-8 bg-soft" : "ms-8 bg-amber-50"}`}><p className="text-xs text-gray-500">{m.is_staff ? "SLASH" : "You"} · {istDateTime(m.created_at)}</p><p className="whitespace-pre-wrap">{m.body}</p></li>))}</ul>
          {!["closed"].includes(t.status) && <form action={replyTicketClient} className="mt-2 flex gap-2"><input type="hidden" name="ticket_id" value={t.id} /><input name="body" required placeholder="Reply" className="flex-1 rounded border-2 px-2 py-1.5 text-sm" /><button className="rounded-full bg-ink px-4 text-sm font-bold text-white">Send</button></form>}
        </details>))}
      {!data?.length && <p className="text-sm text-gray-500">No tickets yet.</p>}
      <p className="mt-6 text-sm text-gray-500">Prefer email? Write to <a className="text-red underline" href="mailto:support@newsslash.in">support@newsslash.in</a> for account and billing help, or <a className="text-red underline" href="mailto:business@newsslash.in">business@newsslash.in</a> for new campaigns and partnerships.</p>
    </>
  );
}
