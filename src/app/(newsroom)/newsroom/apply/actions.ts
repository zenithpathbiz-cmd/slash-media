"use server";
import { revalidatePath } from "next/cache";
import { requireSignedIn } from "@/lib/auth";
import { AGREEMENT_VERSION } from "@/lib/reporters";

export type ApplyState = { error?: string; ok?: string };

const clean = (v: FormDataEntryValue | null, max: number) => String(v ?? "").trim().slice(0, max) || null;

export async function saveApplication(_: ApplyState, form: FormData): Promise<ApplyState> {
  const { db, uid } = await requireSignedIn();
  const submit = form.get("intent") === "submit";
  const { data: existing } = await db.from("reporter_applications").select("status,agreement_accepted_at").eq("user_id", uid).maybeSingle();
  const urls = String(form.get("portfolio_urls") ?? "").split(/\s+/).map((u) => u.trim()).filter((u) => /^https?:\/\/\S+$/.test(u)).slice(0, 10);
  const agreed = form.get("agreement") === "on";
  const row = {
    user_id: uid,
    full_name: clean(form.get("full_name"), 120), phone: clean(form.get("phone"), 20), address: clean(form.get("address"), 500),
    district_id: clean(form.get("district_id"), 40),
    coverage_ids: form.getAll("coverage_ids").map(String).filter(Boolean).slice(0, 20),
    languages: form.getAll("languages").map(String).filter(Boolean),
    requested_role: String(form.get("requested_role") ?? "reporter"),
    experience: clean(form.get("experience"), 4000), portfolio_urls: urls,
    id_type: clean(form.get("id_type"), 30), id_last4: clean(form.get("id_last4"), 4),
    is_adult: form.get("is_adult") === "on",
    agreement_version: agreed ? AGREEMENT_VERSION : null,
    agreement_accepted_at: agreed ? (existing?.agreement_accepted_at ?? new Date().toISOString()) : null,
    status: submit ? "submitted" : (existing?.status === "needs_info" ? "needs_info" : "draft"),
  };
  if (row.phone && !/^\+?[0-9][0-9 -]{7,15}$/.test(row.phone)) return { error: "Enter a valid mobile number, e.g. +91 98765 43210." };
  if (row.id_last4 && !/^[0-9A-Za-z]{4}$/.test(row.id_last4)) return { error: "Enter exactly the last 4 characters of your ID number." };
  const { error } = await db.from("reporter_applications").upsert(row, { onConflict: "user_id" });
  if (error) return { error: error.message.replace(/^.*?:\s*/, "") };
  revalidatePath("/newsroom/apply");
  return { ok: submit ? "Application sent. The verification desk will review it and you will get a notification here." : "Saved. You can come back and finish later." };
}

export async function withdrawApplication() {
  const { db, uid } = await requireSignedIn();
  await db.from("reporter_applications").update({ status: "withdrawn" }).eq("user_id", uid);
  revalidatePath("/newsroom/apply");
}
