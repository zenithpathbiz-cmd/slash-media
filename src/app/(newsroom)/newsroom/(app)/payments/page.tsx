import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { inr, istDate, PAY_METHODS, PAYMENT_KINDS, PAYMENT_STATUS } from "@/lib/reporters";
import { addStoryFee, cancelClaim, decidePayment } from "./actions";
import { ClaimForm } from "./ClaimForm";

type Pay = { id: string; reporter_id: string; kind: string; amount: number; description: string; status: string; review_note: string | null;
  receipt_path: string | null; payment_method: string | null; payment_reference: string | null; paid_at: string | null; created_at: string;
  reporter?: { full_name: string | null; reporter_code: string | null } | null; article?: { headline: string } | null };

const kindLabel = Object.fromEntries(PAYMENT_KINDS) as Record<string, string>;
const STATUSES = ["requested", "approved", "paid", "rejected", "cancelled"];

export default async function Payments({ searchParams }: { searchParams: Promise<{ status?: string; error?: string; sent?: string }> }) {
  const sp = await searchParams;
  const { db, uid, permissions } = await requireNewsroom();
  const desk = permissions.has("payments.manage") || permissions.has("finance.view");
  const canDecide = permissions.has("payments.manage");
  const status = sp.status ?? "requested";
  const sel = "id,reporter_id,kind,amount,description,status,review_note,receipt_path,payment_method,payment_reference,paid_at,created_at,article:articles(headline)";

  const [{ data: mine }, { data: stories }, { data: assignments }, queue, staff] = await Promise.all([
    db.from("reporter_payments").select(sel).eq("reporter_id", uid).order("created_at", { ascending: false }).limit(50),
    db.from("articles").select("id,headline").eq("author_id", uid).order("updated_at", { ascending: false }).limit(40),
    db.from("editorial_assignments").select("id,title").eq("assigned_to", uid).order("created_at", { ascending: false }).limit(30),
    desk ? db.from("reporter_payments").select(`${sel},reporter:profiles!reporter_payments_reporter_id_fkey(full_name,reporter_code)`).eq("status", status).order("created_at").limit(200) : Promise.resolve({ data: null }),
    canDecide ? db.from("profiles").select("id,full_name,reporter_code").not("reporter_code", "is", null).eq("is_active", true).order("full_name") : Promise.resolve({ data: null }),
  ]);
  const my = (mine ?? []) as unknown as Pay[];
  const sum = (s: string[]) => my.filter((p) => s.includes(p.status)).reduce((t, p) => t + Number(p.amount), 0);
  const rows = (queue.data ?? []) as unknown as Pay[];
  const receipts = new Map<string, string>();
  await Promise.all([...rows, ...my].filter((p) => p.receipt_path).map(async (p) => {
    const { data } = await db.storage.from("reporter-docs").createSignedUrl(p.receipt_path!, 600);
    if (data?.signedUrl) receipts.set(p.id, data.signedUrl);
  }));
  const badge = (s: string) => <span className={`rounded px-2 py-0.5 text-xs font-bold ${PAYMENT_STATUS[s]}`}>{s}</span>;
  const input = "rounded border-2 px-2 py-1.5 text-sm";

  return (
    <>
      <PageTitle>Payments</PageTitle>
      {sp.error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{sp.error}</p>}
      {sp.sent && <p role="status" className="mb-4 rounded bg-emerald-50 p-3 text-sm">Claim sent to finance. You&apos;ll get a notification when it is approved or paid.</p>}

      <div className="grid grid-cols-3 gap-3">
        {[["Paid to me", sum(["paid"])], ["Approved, awaiting payout", sum(["approved"])], ["Waiting for approval", sum(["requested"])]].map(([l, v]) => (
          <div key={l as string} className="rounded-lg border-b-4 border-red bg-white p-4 shadow-sm"><p className="text-xl font-black sm:text-2xl">{inr(v as number)}</p><p className="text-xs text-gray-600 sm:text-sm">{l}</p></div>
        ))}
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        {permissions.has("articles.create") && (
          <section className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-black uppercase">New claim</h2>
            <ClaimForm uid={uid} stories={stories ?? []} assignments={assignments ?? []} />
          </section>
        )}
        <section className="rounded-lg bg-white p-5 shadow-sm">
          <h2 className="mb-3 font-black uppercase">My payment history</h2>
          <ul className="divide-y">
            {my.map((p) => (
              <li key={p.id} className="py-3">
                <div className="flex items-start justify-between gap-2"><p className="font-semibold">{inr(Number(p.amount))} · {kindLabel[p.kind]}</p>{badge(p.status)}</div>
                <p className="text-sm text-gray-600">{p.description}{p.article ? ` — ${p.article.headline}` : ""}</p>
                <p className="text-xs text-gray-500">{istDate(p.created_at)}{p.paid_at ? ` · paid ${istDate(p.paid_at)} via ${p.payment_method} (${p.payment_reference})` : ""}{p.review_note ? ` · note: ${p.review_note}` : ""}
                  {receipts.get(p.id) && <> · <a href={receipts.get(p.id)} target="_blank" className="underline">receipt</a></>}</p>
                {p.status === "requested" && <form action={cancelClaim}><input type="hidden" name="id" value={p.id} /><button className="mt-1 text-xs text-red underline">Cancel claim</button></form>}
              </li>
            ))}
            {!my.length && <li className="py-6 text-center text-gray-500">No payments yet.</li>}
          </ul>
        </section>
      </div>

      {desk && (
        <section className="mt-10">
          <h2 className="slash-title mb-4 text-xl">Finance desk</h2>
          <nav className="mb-4 flex flex-wrap gap-2 text-sm">
            {STATUSES.map((s) => <Link key={s} href={`?status=${s}`} className={`rounded-full px-4 py-1.5 font-bold ${s === status ? "bg-ink text-white" : "bg-white"}`}>{s}</Link>)}
          </nav>
          <div className="space-y-3">
            {rows.map((p) => (
              <article key={p.id} className="rounded-lg bg-white p-4 shadow-sm">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="font-bold">{inr(Number(p.amount))} · {kindLabel[p.kind]} <span className="font-normal text-gray-600">— {p.reporter?.full_name ?? "?"} <span className="font-mono text-xs">{p.reporter?.reporter_code}</span></span></p>
                  {badge(p.status)}
                </div>
                <p className="mt-1 text-sm">{p.description}{p.article ? ` — ${p.article.headline}` : ""}</p>
                <p className="text-xs text-gray-500">{istDate(p.created_at)}{receipts.get(p.id) ? <> · <a href={receipts.get(p.id)} target="_blank" className="font-bold text-red underline">View receipt</a></> : " · no receipt"}
                  {p.payment_reference ? ` · ${p.payment_method} ${p.payment_reference}` : ""}{p.review_note ? ` · ${p.review_note}` : ""}</p>
                {canDecide && p.reporter_id !== uid && (p.status === "requested" || p.status === "approved") && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {p.status === "requested" && <form action={decidePayment}><input type="hidden" name="id" value={p.id} /><input type="hidden" name="from" value={status} /><input type="hidden" name="to" value="approved" /><button className="rounded-full bg-emerald-600 px-4 py-1.5 text-sm font-bold text-white">Approve</button></form>}
                    {p.status === "approved" && (
                      <form action={decidePayment} className="flex flex-wrap gap-1"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="from" value={status} /><input type="hidden" name="to" value="paid" />
                        <select name="method" className={input}>{PAY_METHODS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                        <input name="reference" required placeholder="Transaction / UTR no." className={input} />
                        <button className="rounded-full bg-ink px-4 py-1.5 text-sm font-bold text-white">Mark paid</button></form>
                    )}
                    <form action={decidePayment} className="flex gap-1"><input type="hidden" name="id" value={p.id} /><input type="hidden" name="from" value={status} /><input type="hidden" name="to" value="rejected" />
                      <input name="note" required placeholder="Reason" className={`${input} w-36`} /><button className="rounded-full border-2 border-red px-3 py-1 text-sm font-bold text-red">Reject</button></form>
                  </div>
                )}
              </article>
            ))}
            {!rows.length && <p className="rounded-lg bg-white p-8 text-center text-gray-500">Nothing {status}.</p>}
          </div>
          {canDecide && (
            <form action={addStoryFee} className="mt-6 grid gap-2 rounded-lg border-2 border-ink bg-white p-4 sm:grid-cols-6">
              <h3 className="font-black uppercase sm:col-span-6">Add a story fee or bonus (approved)</h3>
              <select name="reporter_id" required className={`${input} sm:col-span-2`}><option value="">Reporter…</option>{(staff.data ?? []).map((r) => <option key={r.id} value={r.id}>{r.full_name} ({r.reporter_code})</option>)}</select>
              <select name="kind" className={input}><option value="story_fee">Story fee</option><option value="bonus">Bonus</option></select>
              <input name="amount" type="number" min="1" step="0.01" required placeholder="₹" className={input} />
              <input name="description" required minLength={3} placeholder="Story / reason" className={`${input} sm:col-span-2`} />
              <button className="rounded-full bg-red px-4 py-2 text-sm font-bold text-white sm:col-span-6">Add payment</button>
            </form>
          )}
        </section>
      )}
    </>
  );
}
