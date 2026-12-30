import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { slugify } from "@/lib/slug";

async function saveCategory(form: FormData) {
  "use server";
  const { db } = await requireNewsroom("settings.manage");
  const id = String(form.get("id") ?? "");
  const names = Object.fromEntries(["hi", "en", "ur", "bho", "mai", "mag", "anp", "bajjika"].map((l) => [l, String(form.get(`name_${l}`) ?? "").trim()]).filter(([, v]) => v));
  if (!names.hi && !names.en) redirect("/newsroom/settings/categories?error=Add+at+least+a+Hindi+or+English+name");
  const row = { names, sort_order: Number(form.get("sort_order")) || 100, is_active: form.get("is_active") === "on", parent_id: String(form.get("parent_id") ?? "") || null };
  const { error } = id ? await db.from("categories").update(row).eq("id", id)
    : await db.from("categories").insert({ ...row, slug: slugify(String(form.get("slug") || names.en || "")).replace(/[^a-z0-9-]/g, "") || `category-${Date.now()}` });
  revalidatePath("/newsroom/settings/categories"); revalidatePath("/[lang]", "layout");
  if (error) redirect(`/newsroom/settings/categories?error=${encodeURIComponent(error.message)}`);
}

type Cat = { id: string; slug: string; names: Record<string, string>; sort_order: number; is_active: boolean; parent_id: string | null };
const f = "w-full rounded border-2 border-gray-200 px-2 py-1 text-sm";

function Row({ c, cats }: { c?: Cat; cats: Cat[] }) {
  return (
    <form action={saveCategory} className="grid items-end gap-2 rounded-lg bg-white p-3 text-xs shadow-sm md:grid-cols-[1fr_1fr_1fr_1fr_5rem_8rem_auto_auto]">
      {c && <input type="hidden" name="id" value={c.id} />}
      {c ? <p className="font-mono text-gray-500 md:self-center">/{c.slug}</p> : <label>URL slug<input name="slug" placeholder="e.g. weather" className={f} /></label>}
      <label>हिंदी<input name="name_hi" defaultValue={c?.names.hi ?? ""} className={f} /></label>
      <label>English<input name="name_en" defaultValue={c?.names.en ?? ""} className={f} /></label>
      <label>اردو<input name="name_ur" dir="rtl" defaultValue={c?.names.ur ?? ""} className={f} /></label>
      <label>Order<input name="sort_order" type="number" defaultValue={c?.sort_order ?? 300} className={f} /></label>
      <label>Parent<select name="parent_id" defaultValue={c?.parent_id ?? ""} className={f}><option value="">—</option>{cats.filter((x) => x.id !== c?.id).map((x) => <option key={x.id} value={x.id}>{x.names.en ?? x.slug}</option>)}</select></label>
      <label className="flex items-center gap-1 pb-1"><input type="checkbox" name="is_active" defaultChecked={c?.is_active ?? true} /> Active</label>
      <button className="rounded-full bg-ink px-3 py-1.5 font-bold text-white hover:bg-red">{c ? "Save" : "Add"}</button>
      {["bho", "mai", "mag", "anp", "bajjika"].map((l) => <input key={l} type="hidden" name={`name_${l}`} value={c?.names[l] ?? ""} />)}
    </form>
  );
}

export default async function Categories({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const { db } = await requireNewsroom("settings.manage");
  const { data: cats } = await db.from("categories").select("id,slug,names,sort_order,is_active,parent_id").order("sort_order");
  return (
    <>
      <PageTitle>Categories</PageTitle>
      <p className="mb-4 text-sm text-gray-600">Names show in each edition&apos;s menu. Editions without their own name fall back to Hindi. Order decides the menu position; the first 12 appear in the top bar.</p>
      {error && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red">{error}</p>}
      <div className="mb-6"><Row cats={cats ?? []} /></div>
      <div className="space-y-2">{(cats ?? []).map((c) => <Row key={c.id} c={c} cats={cats ?? []} />)}</div>
    </>
  );
}
