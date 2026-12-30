import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";

async function updateUser(form: FormData) {
  "use server";
  const { db } = await requireNewsroom();
  const id = String(form.get("id"));
  const languages = form.getAll("languages").map(String);
  const reporter_code = String(form.get("reporter_code") ?? "").trim() || null;
  const { error } = await db.from("profiles").update({
    role: String(form.get("role")), is_active: form.get("is_active") === "on", languages, reporter_code,
  }).eq("id", id);
  revalidatePath("/newsroom/users");
  if (error) redirect(`/newsroom/users?error=${encodeURIComponent(error.message)}`);
}

export default async function Users({ searchParams }: { searchParams: Promise<{ error?: string; q?: string }> }) {
  const { error, q } = await searchParams;
  const { db, profile, uid } = await requireNewsroom("users.manage");
  let query = db.from("profiles").select("id,email,full_name,role,languages,is_active,reporter_code,created_at").order("created_at", { ascending: false }).limit(200);
  if (q) query = query.or(`email.ilike.%${q.replace(/[%_,()]/g, "")}%,full_name.ilike.%${q.replace(/[%_,()]/g, "")}%`);
  const [{ data: users }, { data: langs }, { data: roles }] = await Promise.all([query, db.from("languages").select("code").order("sort_order"), db.from("roles").select("code,name,requires_mfa").order("rank")]);
  return (
    <>
      <PageTitle>Users &amp; roles</PageTitle>
      <p className="mb-4 text-sm text-gray-600">New sign-ups start as <strong>Reader</strong> with no newsroom access. Assign a role to let them in. Leave all languages unticked for access to every edition. 🔒 roles must set up two-step verification at their next sign-in. What each role can do is set under <Link href="/newsroom/roles" className="text-red underline">Roles &amp; permissions</Link>.</p>
      {error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{error}</p>}
      <form className="mb-4"><input name="q" defaultValue={q} placeholder="Search by name or email" className="w-full max-w-sm rounded border-2 px-3 py-2" /></form>
      <div className="space-y-3">
        {(users ?? []).map((u) => (
          <form key={u.id} action={updateUser} className="grid items-center gap-3 rounded-lg bg-white p-4 text-sm shadow-sm lg:grid-cols-[1.4fr_1fr_1.6fr_0.8fr_auto]">
            <input type="hidden" name="id" value={u.id} />
            <div><p className="font-bold">{u.full_name || "—"}</p><p className="text-gray-500">{u.email}</p></div>
            <select name="role" defaultValue={u.role} disabled={u.id === uid} className="rounded border-2 px-2 py-1.5">
              {(roles ?? []).filter((r) => r.code !== "super_admin" || profile.role === "super_admin" || u.role === "super_admin").map((r) => <option key={r.code} value={r.code}>{r.name}{r.requires_mfa ? " 🔒" : ""}</option>)}
            </select>
            <fieldset className="flex flex-wrap gap-x-3 gap-y-1">{(langs ?? []).map((l) => (
              <label key={l.code} className="flex items-center gap-1"><input type="checkbox" name="languages" value={l.code} defaultChecked={u.languages.includes(l.code)} />{l.code}</label>
            ))}</fieldset>
            <div className="space-y-1">
              <input name="reporter_code" defaultValue={u.reporter_code ?? ""} placeholder="Reporter ID" className="w-full rounded border-2 px-2 py-1" />
              <label className="flex items-center gap-1"><input type="checkbox" name="is_active" defaultChecked={u.is_active} disabled={u.id === uid} /> Active</label>
            </div>
            {u.id === uid ? <span className="text-xs text-gray-400">You</span> : <button className="rounded-full bg-ink px-4 py-2 font-bold text-white hover:bg-red">Save</button>}
          </form>
        ))}
      </div>
    </>
  );
}
