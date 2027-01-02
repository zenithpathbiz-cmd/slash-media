import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";

const back = (key: "error" | "ok", msg: string): never => redirect(`/newsroom/users?${key}=${encodeURIComponent(msg)}`);
const str = (form: FormData, k: string) => String(form.get(k) ?? "").trim();

async function updateUser(form: FormData) {
  "use server";
  const { db, uid } = await requireNewsroom("users.manage");
  const id = str(form, "id");
  const languages = form.getAll("languages").map(String);
  const reporter_code = str(form, "reporter_code") || null;
  const is_active = form.get("is_active") === "on";
  const { error } = await db.from("profiles").update({ role: str(form, "role"), languages, reporter_code }).eq("id", id);
  if (error) back("error", error.message);
  if (id !== uid) {
    const { error: e2 } = await db.rpc("admin_set_active", { p_id: id, p_active: is_active });
    if (e2) back("error", e2.message);
  }
  revalidatePath("/newsroom/users");
  back("ok", "Saved");
}

async function createUser(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("users.manage");
  const { error } = await db.rpc("admin_create_user", {
    p_email: str(form, "email"), p_password: String(form.get("password") ?? ""), p_full_name: str(form, "full_name"),
    p_role: str(form, "role"), p_languages: form.getAll("languages").map(String), p_reporter_code: str(form, "reporter_code") || null,
  });
  if (error) back("error", error.message);
  revalidatePath("/newsroom/users");
  back("ok", `Account created for ${str(form, "email")}. Share the password with them privately; privileged roles set up two-step verification at first sign-in.`);
}

async function updateLogin(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("users.manage");
  const password = String(form.get("password") ?? "");
  const { error } = await db.rpc("admin_update_login", {
    p_id: str(form, "id"), p_full_name: str(form, "full_name"), p_email: str(form, "email"), p_password: password || null,
  });
  if (error) back("error", error.message);
  revalidatePath("/newsroom/users");
  back("ok", password ? "Login details and password updated; they have been signed out everywhere" : "Login details updated");
}

async function deleteUser(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("users.manage");
  if (str(form, "confirm") !== "DELETE") back("error", "Type DELETE to confirm");
  const { data, error } = await db.rpc("admin_delete_user", { p_id: str(form, "id") });
  if (error) back("error", error.message);
  revalidatePath("/newsroom/users");
  back("ok", data === "deleted" ? "User deleted" : "This person has stories or records on file, so the account was deactivated and blocked from signing in instead of deleted");
}

async function resetMfa(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("users.manage");
  const { data, error } = await db.rpc("admin_reset_mfa", { p_id: str(form, "id") });
  if (error) back("error", error.message);
  back("ok", data ? "Two-step verification reset. At next sign-in they scan a new QR code in their authenticator app" : "This person had no authenticator set up");
}

const input = "w-full rounded border-2 px-2 py-1.5";

export default async function Users({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string; q?: string }> }) {
  const { error, ok, q } = await searchParams;
  const { db, profile, uid } = await requireNewsroom("users.manage");
  let query = db.from("profiles").select("id,email,full_name,role,languages,is_active,reporter_code,created_at").order("created_at", { ascending: false }).limit(200);
  if (q) query = query.or(`email.ilike.%${q.replace(/[%_,()]/g, "")}%,full_name.ilike.%${q.replace(/[%_,()]/g, "")}%`);
  const [{ data: users }, { data: langs }, { data: roles }] = await Promise.all([query, db.from("languages").select("code").order("sort_order"), db.from("roles").select("code,name,requires_mfa").order("rank")]);
  const isSuper = profile.role === "super_admin";
  const roleOptions = (current?: string) => (roles ?? []).filter((r) => r.code !== "super_admin" || isSuper || current === "super_admin")
    .map((r) => <option key={r.code} value={r.code}>{r.name}{r.requires_mfa ? " 🔒" : ""}</option>);
  const langBoxes = (checked: string[] = []) => (langs ?? []).map((l) => (
    <label key={l.code} className="flex items-center gap-1"><input type="checkbox" name="languages" value={l.code} defaultChecked={checked.includes(l.code)} />{l.code}</label>
  ));

  return (
    <>
      <PageTitle>Users &amp; roles</PageTitle>
      <p className="mb-4 text-sm text-gray-600">New sign-ups start as <strong>Reader</strong> with no newsroom access. Assign a role to let them in. Leave all languages unticked for access to every edition. 🔒 roles must set up two-step verification at their next sign-in. What each role can do is set under <Link href="/newsroom/roles" className="text-red underline">Roles &amp; permissions</Link>.</p>
      {error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{error}</p>}
      {ok && <p role="status" className="mb-4 rounded bg-green-50 p-3 text-sm text-green-800">{ok}</p>}

      <details className="mb-6 rounded-lg bg-white p-4 shadow-sm">
        <summary className="cursor-pointer font-bold">➕ Add a new user</summary>
        <form action={createUser} className="mt-4 grid gap-3 text-sm md:grid-cols-2">
          <label>Full name<input name="full_name" required className={input} /></label>
          <label>Email<input name="email" type="email" required autoComplete="off" className={input} /></label>
          <label>Temporary password (10+ characters)<input name="password" type="password" minLength={10} required autoComplete="new-password" className={input} /></label>
          <label>Role<select name="role" defaultValue="reporter" className={input}>{roleOptions()}</select></label>
          <label>Reporter ID (optional)<input name="reporter_code" placeholder="e.g. SLASH-0003" className={input} /></label>
          <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1"><legend className="mb-1">Languages (none = all)</legend>{langBoxes()}</fieldset>
          <div className="md:col-span-2"><button className="rounded-full bg-red px-5 py-2 font-bold text-white">Create account</button></div>
        </form>
      </details>

      <form className="mb-4"><input name="q" defaultValue={q} placeholder="Search by name or email" className="w-full max-w-sm rounded border-2 px-3 py-2" /></form>
      <div className="space-y-3">
        {(users ?? []).map((u) => {
          const me = u.id === uid;
          const locked = u.role === "super_admin" && !isSuper;
          return (
            <div key={u.id} className={`rounded-lg bg-white p-4 text-sm shadow-sm ${u.is_active ? "" : "opacity-70"}`}>
              <form action={updateUser} className="grid items-center gap-3 lg:grid-cols-[1.4fr_1fr_1.6fr_0.8fr_auto]">
                <input type="hidden" name="id" value={u.id} />
                <div><p className="font-bold">{u.full_name || "—"}{!u.is_active && <span className="ml-2 rounded bg-gray-200 px-1.5 text-xs">Inactive</span>}</p><p className="break-all text-gray-500">{u.email}</p></div>
                <select name="role" defaultValue={u.role} disabled={me || locked} className="rounded border-2 px-2 py-1.5">{roleOptions(u.role)}</select>
                <fieldset className="flex flex-wrap gap-x-3 gap-y-1" disabled={locked}>{langBoxes(u.languages)}</fieldset>
                <div className="space-y-1">
                  <input name="reporter_code" defaultValue={u.reporter_code ?? ""} placeholder="Reporter ID" disabled={locked} className="w-full rounded border-2 px-2 py-1" />
                  <label className="flex items-center gap-1"><input type="checkbox" name="is_active" defaultChecked={u.is_active} disabled={me || locked} /> Active</label>
                </div>
                {me ? <span className="text-xs text-gray-400">You</span> : locked ? <span className="text-xs text-gray-400">Super Admin only</span>
                  : <button className="rounded-full bg-ink px-4 py-2 font-bold text-white hover:bg-red">Save</button>}
              </form>
              {!locked && (
                <div className="mt-3 flex flex-wrap gap-4 border-t pt-3">
                  <details className="min-w-0 flex-1">
                    <summary className="cursor-pointer font-bold text-gray-700">✏️ Edit name, email or password</summary>
                    <form action={updateLogin} className="mt-3 grid gap-2 md:grid-cols-3">
                      <input type="hidden" name="id" value={u.id} />
                      <label>Full name<input name="full_name" defaultValue={u.full_name ?? ""} required className={input} /></label>
                      <label>Email<input name="email" type="email" defaultValue={u.email ?? ""} required className={input} /></label>
                      <label>New password (leave blank to keep)<input name="password" type="password" minLength={10} autoComplete="new-password" className={input} /></label>
                      <div className="md:col-span-3"><button className="rounded-full bg-ink px-4 py-2 font-bold text-white hover:bg-red">Update login</button></div>
                    </form>
                  </details>
                  <form action={resetMfa}>
                    <input type="hidden" name="id" value={u.id} />
                    <button className="font-bold text-gray-700 underline">🔐 Reset 2-step verification</button>
                  </form>
                  {!me && (
                    <details>
                      <summary className="cursor-pointer font-bold text-red">🗑️ Delete user</summary>
                      <form action={deleteUser} className="mt-3 space-y-2">
                        <input type="hidden" name="id" value={u.id} />
                        <p className="max-w-xs text-xs text-gray-600">People with published stories or payment records are deactivated and blocked instead, so the archive stays intact.</p>
                        <label className="block">Type <strong>DELETE</strong> to confirm<input name="confirm" required autoComplete="off" className={input} /></label>
                        <button className="rounded-full bg-red px-4 py-2 font-bold text-white">Delete permanently</button>
                      </form>
                    </details>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </>
  );
}
