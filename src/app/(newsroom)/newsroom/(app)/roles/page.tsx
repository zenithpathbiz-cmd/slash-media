import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";

async function togglePermission(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("roles.manage");
  const role = String(form.get("role")); const perm = String(form.get("perm"));
  const { error } = form.get("granted") === "1"
    ? await db.from("role_permissions").delete().eq("role_code", role).eq("permission_code", perm)
    : await db.from("role_permissions").insert({ role_code: role, permission_code: perm });
  revalidatePath("/newsroom/roles");
  if (error) redirect(`/newsroom/roles?error=${encodeURIComponent(error.message)}`);
}

async function toggleMfa(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("roles.manage");
  const { error } = await db.from("roles").update({ requires_mfa: form.get("on") !== "1" }).eq("code", String(form.get("role")));
  revalidatePath("/newsroom/roles");
  if (error) redirect(`/newsroom/roles?error=${encodeURIComponent(error.message)}`);
}

export default async function Roles({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { db, permissions } = await requireNewsroom();
  if (!permissions.has("users.manage") && !permissions.has("roles.manage")) redirect("/newsroom?denied=1");
  const canEdit = permissions.has("roles.manage");
  const [{ data: roles }, { data: perms }, { data: matrix }, { data: counts }] = await Promise.all([
    db.from("roles").select("code,name,department,requires_mfa,is_system").neq("code", "reader").order("rank"),
    db.from("permissions").select("code,name,module,description").order("sort_order"),
    db.from("role_permissions").select("role_code,permission_code"),
    db.from("profiles").select("role"),
  ]);
  const has = new Set((matrix ?? []).map((m) => `${m.role_code}|${m.permission_code}`));
  const people = (code: string) => (counts ?? []).filter((c) => c.role === code).length;
  return (
    <>
      <PageTitle>Roles &amp; permissions</PageTitle>
      <p className="mb-4 max-w-3xl text-sm text-gray-600">
        This matrix is enforced by the database itself. {canEdit ? "Click a cell to grant or remove a permission; changes apply immediately and are recorded in the audit log." : "Only a Super Admin can change it."}
        {" "}Roles marked 🔒 must use two-step verification. Super Admin permissions are fixed.
      </p>
      {error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{error}</p>}
      <div className="overflow-auto rounded-lg bg-white shadow-sm">
        <table className="text-xs">
          <thead className="sticky top-0 z-10 bg-ink text-white">
            <tr>
              <th className="sticky left-0 z-20 bg-ink p-2 text-left">Role</th>
              {(perms ?? []).map((p) => <th key={p.code} title={p.description ?? ""} className="min-w-20 p-2 align-bottom font-semibold"><span className="block text-[10px] font-normal text-white/60">{p.module}</span>{p.name}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y">
            {(roles ?? []).map((r) => (
              <tr key={r.code} className="hover:bg-soft">
                <th className="sticky left-0 bg-white p-2 text-left font-semibold">
                  <span className="block whitespace-nowrap">{r.name}</span>
                  <span className="flex items-center gap-1 font-normal text-gray-500">{r.department} · {people(r.code)} people
                    {canEdit && r.code !== "super_admin" ? (
                      <form action={toggleMfa}><input type="hidden" name="role" value={r.code} /><input type="hidden" name="on" value={r.requires_mfa ? "1" : "0"} />
                        <button title="Toggle two-step verification requirement" className={r.requires_mfa ? "" : "opacity-30"}>🔒</button></form>
                    ) : r.requires_mfa && <span title="Two-step verification required">🔒</span>}
                  </span>
                </th>
                {(perms ?? []).map((p) => {
                  const on = has.has(`${r.code}|${p.code}`);
                  const locked = !canEdit || r.code === "super_admin";
                  return (
                    <td key={p.code} className="p-1 text-center">
                      {locked ? <span className={on ? "text-red" : "text-gray-300"}>{on ? "●" : "○"}</span> : (
                        <form action={togglePermission}>
                          <input type="hidden" name="role" value={r.code} /><input type="hidden" name="perm" value={p.code} /><input type="hidden" name="granted" value={on ? "1" : "0"} />
                          <button aria-label={`${on ? "Remove" : "Grant"} ${p.name} for ${r.name}`} className={`size-7 rounded text-base ${on ? "text-red hover:bg-red/10" : "text-gray-300 hover:bg-gray-100"}`}>{on ? "●" : "○"}</button>
                        </form>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-xs text-gray-500">Business permissions (CRM, ads, finance, comments, social) are ready for the modules arriving in later phases.</p>
    </>
  );
}
