"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireNewsroom } from "@/lib/auth";
import { SLOTS, toPaise } from "@/lib/commerce";

const fail = (path: string, msg: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg.replace(/^.*?:\s*/, ""))}`);
const day = (v: FormDataEntryValue | null, end = false) => new Date(`${String(v)}T${end ? "23:59:59" : "00:00:00"}+05:30`).toISOString();

export async function staffCreateCampaign(form: FormData) {
  const { db } = await requireNewsroom("ads.manage");
  const rate = toPaise(form.get("rate")), budget = toPaise(form.get("budget"));
  const { data, error } = await db.from("ad_campaigns").insert({
    account_id: String(form.get("account_id")), name: String(form.get("name") ?? "").trim(), pricing_model: String(form.get("pricing_model")),
    rate_paise: Number.isNaN(rate) ? 0 : rate, budget_paise: Number.isNaN(budget) ? 0 : budget,
    start_at: day(form.get("start")), end_at: day(form.get("end"), true), status: "draft",
  }).select("id").single();
  if (error) fail("/newsroom/ads", error.message);
  redirect(`/newsroom/ads/${data!.id}`);
}

export async function staffUpdateCampaign(form: FormData) {
  const { db } = await requireNewsroom("ads.manage");
  const id = String(form.get("id"));
  const rate = toPaise(form.get("rate")), budget = toPaise(form.get("budget"));
  const num = (k: string) => { const n = Number(form.get(k)); return Number.isFinite(n) && n > 0 ? Math.round(n) : null; };
  const { error } = await db.from("ad_campaigns").update({
    name: String(form.get("name") ?? "").trim(), pricing_model: String(form.get("pricing_model")),
    rate_paise: Number.isNaN(rate) ? 0 : rate, budget_paise: Number.isNaN(budget) ? 0 : budget,
    start_at: day(form.get("start")), end_at: day(form.get("end"), true),
    impression_limit: num("impression_limit"), click_limit: num("click_limit"), frequency_cap: Number(form.get("frequency_cap") ?? 0) || 0,
    languages: form.getAll("languages").map(String), location_ids: form.getAll("location_ids").map(String),
    category_ids: form.getAll("category_ids").map(String), devices: form.getAll("devices").map(String), notes: String(form.get("notes") ?? "") || null,
  }).eq("id", id);
  if (error) fail(`/newsroom/ads/${id}`, error.message);
  revalidatePath(`/newsroom/ads/${id}`);
}

export async function setCampaignStatus(form: FormData) {
  const { db } = await requireNewsroom("ads.manage");
  const id = String(form.get("id"));
  const status = String(form.get("status"));
  const { error } = await db.from("ad_campaigns").update({ status, reject_reason: String(form.get("reason") ?? "") || null }).eq("id", id);
  if (error) fail(`/newsroom/ads/${id}`, error.message);
  revalidatePath(`/newsroom/ads/${id}`);
  revalidatePath("/newsroom/ads");
}

export async function reviewCreative(form: FormData) {
  const { db } = await requireNewsroom("ads.manage");
  const campaign = String(form.get("campaign_id"));
  const { error } = await db.from("ad_creatives").update({ status: String(form.get("status")), reject_reason: String(form.get("reason") ?? "") || null }).eq("id", String(form.get("id")));
  if (error) fail(`/newsroom/ads/${campaign}`, error.message);
  revalidatePath(`/newsroom/ads/${campaign}`);
}

export async function saveRateCard(form: FormData) {
  const { db } = await requireNewsroom("ads.manage");
  const slots: Record<string, { per_day_paise: number; cpm_paise: number }> = {};
  for (const [k] of SLOTS) {
    const d = toPaise(form.get(`${k}_day`)), c = toPaise(form.get(`${k}_cpm`));
    slots[k] = { per_day_paise: Number.isNaN(d) ? 0 : d, cpm_paise: Number.isNaN(c) ? 0 : c };
  }
  const { error } = await db.from("site_settings").update({ value: { currency: "INR", gst_rate: Number(form.get("gst_rate") ?? 18), slots }, updated_at: new Date().toISOString() }).eq("key", "ad_rate_card");
  if (error) fail("/newsroom/ads?tab=rates", error.message);
  revalidatePath("/newsroom/ads");
  redirect("/newsroom/ads?tab=rates&saved=1");
}
