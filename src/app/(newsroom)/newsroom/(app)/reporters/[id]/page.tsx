import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { APPLICATION_STATUS, DOC_KINDS, FIELD_ROLES, ID_TYPES, istDate } from "@/lib/reporters";
import { reviewApplication } from "../actions";

export default async function ApplicationDetail({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const [{ id }, { error }] = await Promise.all([params, searchParams]);
  const { db } = await requireNewsroom("reporters.manage");
  const { data: a } = await db.from("reporter_applications").select("*, district:geographic_locations(names), profile:profiles!reporter_applications_user_id_fkey(email,role,created_at)").eq("id", id).maybeSingle();
  if (!a) notFound();
  const [{ data: docs }, { data: coverage }] = await Promise.all([
    db.from("reporter_documents").select("id,kind,storage_path,mime,created_at").eq("user_id", a.user_id).neq("kind", "receipt").order("created_at", { ascending: false }),
    a.coverage_ids?.length ? db.from("geographic_locations").select("names").in("id", a.coverage_ids) : Promise.resolve({ data: [] as { names: Record<string, string> }[] }),
  ]);
  const signed = await Promise.all((docs ?? []).map(async (d) => ({ ...d, url: (await db.storage.from("reporter-docs").createSignedUrl(d.storage_path, 600)).data?.signedUrl })));
  const kindLabel = Object.fromEntries(DOC_KINDS) as Record<string, string>;
  const st = APPLICATION_STATUS[a.status];
  const profile = a.profile as { email: string; role: string; created_at: string } | null;
  const row = (k: string, v: React.ReactNode) => <div className="grid grid-cols-3 gap-2 py-2"><dt className="text-sm text-gray-500">{k}</dt><dd className="col-span-2">{v || "—"}</dd></div>;
  return (
    <>
      <PageTitle action={<Link href="/newsroom/reporters" className="text-sm underline">← All applications</Link>}>{a.full_name ?? "Application"}</PageTitle>
      {error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{error}</p>}
      <div className="grid gap-6 lg:grid-cols-3">
        <section className="rounded-lg bg-white p-5 shadow-sm lg:col-span-2">
          <p className={`mb-3 inline-block rounded px-2 py-0.5 text-xs font-bold ${st.tone}`}>{st.label}</p>
          <dl className="divide-y">
            {row("Account", `${profile?.email} · current role ${profile?.role} · joined ${profile ? istDate(profile.created_at) : ""}`)}
            {row("Phone", a.phone && <a href={`tel:${a.phone}`} className="underline">{a.phone}</a>)}
            {row("Address", a.address)}
            {row("Home district", (a.district as { names: Record<string, string> } | null)?.names?.hi)}
            {row("Also covers", (coverage ?? []).map((c) => c.names.hi).join(", "))}
            {row("Languages", (a.languages as string[]).join(", "))}
            {row("Wants to join as", a.requested_role)}
            {row("Experience", <span className="whitespace-pre-wrap">{a.experience}</span>)}
            {row("Work links", (a.portfolio_urls as string[]).map((u) => <a key={u} href={u} target="_blank" rel="noopener noreferrer nofollow" className="block break-all text-red underline">{u}</a>))}
            {row("ID", `${(Object.fromEntries(ID_TYPES) as Record<string, string>)[a.id_type] ?? "—"} ending ${a.id_last4 ?? "—"}`)}
            {row("18 or older", a.is_adult ? "Yes (self-declared)" : "No")}
            {row("Agreement", a.agreement_accepted_at ? `${a.agreement_version}, accepted ${istDate(a.agreement_accepted_at)}` : "Not accepted")}
            {row("Submitted", a.submitted_at && istDate(a.submitted_at))}
            {a.review_note && row("Last desk note", a.review_note)}
          </dl>
        </section>
        <section className="space-y-4">
          <div className="rounded-lg bg-white p-5 shadow-sm">
            <h2 className="mb-3 font-black uppercase">Documents</h2>
            <p className="mb-3 text-xs text-gray-500">Private. Links expire in 10 minutes. Check that the name and photo match the ID.</p>
            <ul className="space-y-3">
              {signed.map((d) => (
                <li key={d.id}>
                  <a href={d.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-red underline">{kindLabel[d.kind] ?? d.kind}</a>
                  {d.url && d.mime?.startsWith("image/") && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={d.url} alt={d.kind} className="mt-1 max-h-48 rounded border" />
                  )}
                </li>
              ))}
              {!signed.length && <li className="text-gray-500">No documents uploaded.</li>}
            </ul>
          </div>
          {a.status === "submitted" && (
            <form action={reviewApplication} className="space-y-3 rounded-lg border-2 border-ink bg-white p-5 shadow-sm">
              <h2 className="font-black uppercase">Decision</h2>
              <input type="hidden" name="id" value={a.id} />
              <label className="block text-sm font-semibold">Role to grant
                <select name="role" defaultValue={a.requested_role} className="mt-1 w-full rounded border-2 px-2 py-2">{FIELD_ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
              </label>
              <label className="block text-sm font-semibold">ID card valid for
                <select name="months" defaultValue="12" className="mt-1 w-full rounded border-2 px-2 py-2"><option value="6">6 months</option><option value="12">12 months</option><option value="24">24 months</option></select>
              </label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="use_photo" defaultChecked className="accent-red" /> Put the applicant&apos;s photo on the ID card (makes it public on the verification page)</label>
              <label className="block text-sm font-semibold">Note to applicant <span className="font-normal text-gray-500">(required to reject or ask for more)</span>
                <textarea name="note" rows={3} maxLength={2000} className="mt-1 w-full rounded border-2 px-2 py-2" />
              </label>
              <div className="flex flex-wrap gap-2">
                <button name="decision" value="approve" className="rounded-full bg-emerald-600 px-4 py-2 text-sm font-bold text-white">Approve &amp; issue card</button>
                <button name="decision" value="needs_info" className="rounded-full border-2 border-amber-500 px-4 py-2 text-sm font-bold">Ask for more info</button>
                <button name="decision" value="reject" className="rounded-full border-2 border-red px-4 py-2 text-sm font-bold text-red">Reject</button>
              </div>
            </form>
          )}
        </section>
      </div>
    </>
  );
}
