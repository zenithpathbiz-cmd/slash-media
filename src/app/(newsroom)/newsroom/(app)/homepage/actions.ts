"use server";
import { revalidatePath } from "next/cache";
import { requireNewsroom } from "@/lib/auth";

const TYPES = ["lead","latest","category","story_type","tag","location","vertical","most_read","editors_picks","trending_topics","districts","tip_promo","newsletter"];
const LAYOUTS = ["grid","list","strip","feature"];

function refresh() { revalidatePath("/newsroom/homepage"); revalidatePath("/[lang]", "page"); }

export async function saveSection(form: FormData): Promise<{ error?: string }> {
  const { db } = await requireNewsroom("homepage.manage");
  const id = String(form.get("id") ?? "");
  const type = String(form.get("section_type"));
  const layout = String(form.get("layout") ?? "grid");
  if (!TYPES.includes(type) || !LAYOUTS.includes(layout)) return { error: "Invalid section" };
  const row = {
    section_type: type, layout,
    title: Object.fromEntries(["hi", "en", "ur"].map((l) => [l, String(form.get(`title_${l}`) ?? "").trim()]).filter(([, v]) => v)),
    filter_value: String(form.get("filter_value") ?? "").trim() || null,
    item_limit: Math.min(24, Math.max(1, Number(form.get("item_limit")) || 4)),
    is_active: form.get("is_active") === "on",
    updated_at: new Date().toISOString(),
  };
  const lang = String(form.get("language_code") ?? "") || null;
  const { error } = id
    ? await db.from("homepage_sections").update(row).eq("id", id)
    : await db.from("homepage_sections").insert({ ...row, language_code: lang, position: Number(form.get("position")) || 999 });
  refresh();
  return error ? { error: error.message } : {};
}

export async function deleteSection(id: string) {
  const { db } = await requireNewsroom("homepage.manage");
  await db.from("homepage_sections").delete().eq("id", id);
  refresh();
}

export async function reorderSections(ids: string[]) {
  const { db } = await requireNewsroom("homepage.manage");
  await Promise.all(ids.map((id, i) => db.from("homepage_sections").update({ position: (i + 1) * 10 }).eq("id", id)));
  refresh();
}

/** Give one edition its own layout, starting from a copy of the shared one. */
export async function copySharedTo(lang: string) {
  const { db } = await requireNewsroom("homepage.manage");
  const { data } = await db.from("homepage_sections").select("position,section_type,title,filter_value,layout,item_limit,is_active").is("language_code", null);
  if (data?.length) await db.from("homepage_sections").insert(data.map((r) => ({ ...r, language_code: lang })));
  refresh();
}

export async function resetToShared(lang: string) {
  const { db } = await requireNewsroom("homepage.manage");
  await db.from("homepage_sections").delete().eq("language_code", lang);
  refresh();
}
