import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";

const CHILD: Record<string, string> = { country: "state", state: "district", district: "block", subdivision: "block", block: "panchayat", panchayat: "village" };

async function addLocation(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("settings.manage");
  const parent = String(form.get("parent_id"));
  const en = String(form.get("name_en") ?? "").trim(); const hi = String(form.get("name_hi") ?? "").trim();
  const level = String(form.get("level"));
  const slug = en.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  if (!en || !hi || !slug) redirect(`/newsroom/settings/locations?parent=${parent}&error=Hindi+and+English+names+are+required`);
  const { error } = await db.from("geographic_locations").insert({ parent_id: parent, level, slug: `${slug}-${parent.slice(0, 4)}`, names: { hi, en } });
  revalidatePath("/newsroom/settings/locations");
  redirect(`/newsroom/settings/locations?parent=${parent}${error ? `&error=${encodeURIComponent(error.message)}` : ""}`);
}

async function toggleLocation(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("settings.manage");
  await db.from("geographic_locations").update({ is_active: form.get("active") !== "1" }).eq("id", String(form.get("id")));
  revalidatePath("/newsroom/settings/locations");
}

export default async function Locations({ searchParams }: { searchParams: Promise<{ parent?: string; error?: string }> }) {
  const { parent, error } = await searchParams;
  const { db } = await requireNewsroom("settings.manage");
  const { data: all } = await db.from("geographic_locations").select("id,slug,level,names,parent_id,is_active,sort_order").order("sort_order").limit(5000);
  const rows = all ?? [];
  const bihar = rows.find((r) => r.level === "state" && r.slug === "bihar");
  const current = rows.find((r) => r.id === (parent ?? bihar?.id));
  const trail: typeof rows = [];
  for (let c = current; c; c = rows.find((r) => r.id === c!.parent_id)) trail.unshift(c);
  const children = rows.filter((r) => r.parent_id === current?.id);
  const childLevel = current ? CHILD[current.level] : null;
  return (
    <>
      <PageTitle>Regions &amp; places</PageTitle>
      <nav className="mb-4 flex flex-wrap items-center gap-1 text-sm">
        {trail.map((c, i) => <span key={c.id}>{i > 0 && <span className="mx-1 text-red">/</span>}<Link href={`?parent=${c.id}`} className="font-semibold hover:text-red">{c.names.en}</Link> <span className="text-xs text-gray-400">{c.level}</span></span>)}
      </nav>
      {error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{error}</p>}
      {childLevel && current && (
        <form action={addLocation} className="mb-6 flex flex-wrap items-end gap-2 rounded-lg bg-white p-3 text-sm shadow-sm">
          <input type="hidden" name="parent_id" value={current.id} />
          <label>Type<select name="level" defaultValue={childLevel} className="block rounded border-2 px-2 py-1.5">
            {(current.level === "district" ? ["subdivision", "block"] : [childLevel]).map((l) => <option key={l}>{l}</option>)}
          </select></label>
          <label>Name (हिंदी)<input name="name_hi" required className="block rounded border-2 px-2 py-1.5" /></label>
          <label>Name (English)<input name="name_en" required className="block rounded border-2 px-2 py-1.5" /></label>
          <button className="rounded-full bg-ink px-4 py-2 font-bold text-white hover:bg-red">+ Add to {current.names.en}</button>
        </form>
      )}
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {children.map((c) => (
          <li key={c.id} className={`flex items-center justify-between rounded-lg bg-white p-3 shadow-sm ${c.is_active ? "" : "opacity-50"}`}>
            <Link href={`?parent=${c.id}`} className="font-semibold hover:text-red">{c.names.hi} / {c.names.en} <span className="text-xs font-normal text-gray-500">{c.level} · {rows.filter((r) => r.parent_id === c.id).length} inside</span></Link>
            <form action={toggleLocation}><input type="hidden" name="id" value={c.id} /><input type="hidden" name="active" value={c.is_active ? "1" : "0"} /><button className="text-xs underline">{c.is_active ? "Hide" : "Show"}</button></form>
          </li>
        ))}
        {!children.length && <li className="text-sm text-gray-500">Nothing added here yet.</li>}
      </ul>
      <p className="mt-6 text-xs text-gray-500">Hierarchy: Country → State → District → Subdivision → Block → Panchayat → Village. Stories tagged to a block or village also appear on their district page.</p>
    </>
  );
}
