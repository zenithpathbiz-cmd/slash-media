import Image from "next/image";
import Link from "next/link";
import { requireSignedIn } from "@/lib/auth";
import { ApplyForm } from "@/components/newsroom/ApplyForm";
import { DocUpload } from "@/components/newsroom/DocUpload";
import { APPLICATION_STATUS, DOC_KINDS } from "@/lib/reporters";
import { signOut } from "../actions";
import { withdrawApplication } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "Become a SLASH reporter" };

export default async function Apply() {
  const s = await requireSignedIn();
  const { db, uid, profile } = s;
  const [{ data: app }, { data: docs }, { data: districts }] = await Promise.all([
    db.from("reporter_applications").select("*").eq("user_id", uid).maybeSingle(),
    db.from("reporter_documents").select("kind").eq("user_id", uid),
    db.from("geographic_locations").select("id,names").eq("level", "district").eq("is_active", true).order("sort_order").order("slug"),
  ]);
  const has = new Set((docs ?? []).map((d) => d.kind as string));
  const status = (app?.status as string | undefined) ?? "new";
  const locked = ["submitted", "approved", "rejected", "withdrawn"].includes(status);
  const staff = s.permissions.has("newsroom.access");
  const st = APPLICATION_STATUS[status];
  return (
    <main className="mx-auto max-w-2xl p-4 pb-16">
      <header className="mb-6 flex items-center justify-between">
        <Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="h-10 w-auto" priority />
        <form action={signOut}><button className="text-sm text-gray-600 underline">Sign out</button></form>
      </header>
      <div className="rounded-lg border-t-8 border-red bg-white p-5 shadow-xl sm:p-8">
        <h1 className="slash-title text-2xl">Become a SLASH reporter</h1>
        <p className="mt-2 text-gray-600">Report from your district in your language. Fill in this form from your phone — it saves as you go, and our verification desk reviews every application personally.</p>
        {staff && <p className="mt-4 rounded bg-emerald-50 p-3 text-sm">You already have newsroom access as <strong>{s.roleName}</strong>. <Link href="/newsroom" className="font-bold underline">Open the newsroom →</Link></p>}
        {st && (
          <div className={`mt-4 rounded p-3 text-sm ${st.tone}`}>
            <strong>Status: {st.label}</strong>
            {app?.review_note && <p className="mt-1">Note from the desk: {app.review_note}</p>}
            {status === "approved" && <p className="mt-1">Welcome aboard! <Link href="/newsroom/id-card" className="font-bold underline">See your ID card →</Link></p>}
            {status === "rejected" && <p className="mt-1">You can write to the bureau if you think this is a mistake.</p>}
          </div>
        )}
        <section className="mt-6 space-y-2">
          <h2 className="font-black uppercase">Documents</h2>
          {DOC_KINDS.map(([kind, label]) => <DocUpload key={kind} uid={uid} kind={kind} label={label} done={has.has(kind)} disabled={locked} />)}
          <p className="text-xs text-gray-500">* Required. Your photo is used on your SLASH ID card.</p>
        </section>
        <div className="mt-8">
          <ApplyForm app={app} locked={locked} defaultName={profile?.full_name ?? ""}
            districts={(districts ?? []).map((d) => ({ id: d.id as string, name: `${(d.names as Record<string, string>).hi ?? ""} · ${(d.names as Record<string, string>).en ?? ""}` }))} />
        </div>
        {status === "submitted" && (
          <form action={withdrawApplication} className="mt-6 text-center"><button className="text-sm text-gray-600 underline">Withdraw my application</button></form>
        )}
      </div>
      <p className="mt-6 text-center text-xs text-gray-500">SLASH never asks for money to join, and never tracks your location.</p>
    </main>
  );
}
