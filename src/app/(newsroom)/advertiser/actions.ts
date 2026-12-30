"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSignedIn } from "@/lib/auth";
import { requireAdvertiser } from "@/lib/advertiser";
import { toPaise } from "@/lib/commerce";

const s = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max) || null;
const fail = (path: string, msg: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg.replace(/^.*?:\s*/, ""))}`);
const day = (v: FormDataEntryValue | null, end = false) => new Date(`${String(v)}T${end ? "23:59:59" : "00:00:00"}+05:30`).toISOString();

export async function signupAdvertiser(form: FormData) {
  const { db } = await requireSignedIn();
  const gstin = s(form, "gstin", 15)?.toUpperCase() ?? null;
  if (gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(gstin)) fail("/advertiser/signup", "GSTIN format looks wrong (15 characters, e.g. 10ABCDE1234F1Z5)");
  const { error } = await db.rpc("register_advertiser", {
    p_company: s(form, "company", 200), p_contact: s(form, "contact", 160), p_phone: s(form, "phone", 30),
    p_gstin: gstin, p_address: s(form, "address", 1000), p_state: s(form, "state_code", 2), p_website: s(form, "website", 300),
  });
  if (error) fail("/advertiser/signup", error.message);
  redirect("/advertiser");
}

export async function createCampaign(form: FormData) {
  const { db, accountId } = await requireAdvertiser();
  const budget = toPaise(form.get("budget"));
  const notes = [s(form, "notes", 1500), form.getAll("slots").length ? `Placements wanted: ${form.getAll("slots").join(", ")}` : null].filter(Boolean).join("\n");
  const { data, error } = await db.from("ad_campaigns").insert({
    account_id: accountId, name: s(form, "name", 160), start_at: day(form.get("start")), end_at: day(form.get("end"), true),
    languages: form.getAll("languages").map(String), location_ids: form.getAll("location_ids").map(String),
    category_ids: form.getAll("category_ids").map(String), devices: form.getAll("devices").map(String),
    budget_paise: Number.isNaN(budget) ? 0 : budget, notes: notes || null, status: "draft",
  }).select("id").single();
  if (error) fail("/advertiser/campaigns/new", error.message);
  redirect(`/advertiser/campaigns/${data!.id}?created=1`);
}

export async function submitCampaign(form: FormData) {
  const { db } = await requireAdvertiser();
  const id = String(form.get("id"));
  const { count } = await db.from("ad_creatives").select("id", { count: "exact", head: true }).eq("campaign_id", id);
  if (!count) fail(`/advertiser/campaigns/${id}`, "Add at least one creative (image, video or text ad) before submitting");
  const { error } = await db.from("ad_campaigns").update({ status: String(form.get("status") ?? "pending_approval") }).eq("id", id);
  if (error) fail(`/advertiser/campaigns/${id}`, error.message);
  revalidatePath(`/advertiser/campaigns/${id}`);
}

export async function pauseCampaign(form: FormData) {
  const { db } = await requireAdvertiser();
  const id = String(form.get("id"));
  const { error } = await db.from("ad_campaigns").update({ status: String(form.get("status")) }).eq("id", id);
  if (error) fail(`/advertiser/campaigns/${id}`, error.message);
  revalidatePath(`/advertiser/campaigns/${id}`);
}

export async function requestQuote(form: FormData) {
  const { db, accountId, uid } = await requireAdvertiser();
  const id = String(form.get("id"));
  const { data: t, error } = await db.from("support_tickets").insert({ account_id: accountId, subject: `Quotation request: ${s(form, "name", 150)}`, category: "billing" }).select("id").single();
  if (error) fail(`/advertiser/campaigns/${id}`, error.message);
  await db.from("ticket_messages").insert({ ticket_id: t!.id, created_by: uid, body: `Please send a quotation for campaign ${s(form, "name", 150)} (/newsroom/ads/${id}). ${s(form, "message", 2000) ?? ""}` });
  redirect(`/advertiser/campaigns/${id}?quote=1`);
}

export async function reportPayment(form: FormData) {
  const { db } = await requireAdvertiser();
  const id = String(form.get("invoice_id"));
  const amount = toPaise(form.get("amount"));
  if (Number.isNaN(amount) || amount <= 0) fail(`/advertiser/invoices/${id}`, "Enter the amount you paid");
  const ref = s(form, "reference", 120);
  if (!ref) fail(`/advertiser/invoices/${id}`, "Enter the UTR / transaction ID so we can match your payment");
  const { error } = await db.from("payments_received").insert({ invoice_id: id, amount_paise: amount, method: s(form, "method"), reference: ref, received_on: s(form, "paid_on") ?? undefined, status: "submitted" });
  if (error) fail(`/advertiser/invoices/${id}`, error.message);
  redirect(`/advertiser/invoices/${id}?reported=1`);
}

export async function openTicket(form: FormData) {
  const { db, accountId, uid } = await requireAdvertiser();
  const { data: t, error } = await db.from("support_tickets").insert({ account_id: accountId, subject: s(form, "subject", 200), category: s(form, "category") ?? "general" }).select("id").single();
  if (error) fail("/advertiser/support", error.message);
  await db.from("ticket_messages").insert({ ticket_id: t!.id, body: s(form, "body", 4000), created_by: uid });
  revalidatePath("/advertiser/support");
}

export async function replyTicketClient(form: FormData) {
  const { db, uid } = await requireAdvertiser();
  const { error } = await db.from("ticket_messages").insert({ ticket_id: String(form.get("ticket_id")), body: s(form, "body", 4000), created_by: uid });
  if (error) fail("/advertiser/support", error.message);
  revalidatePath("/advertiser/support");
}

export async function updateMyAccount(form: FormData) {
  const { db, accountId } = await requireAdvertiser();
  const gstin = s(form, "gstin", 15)?.toUpperCase() ?? null;
  const { error } = await db.from("crm_accounts").update({
    name: s(form, "name", 200), gstin, billing_address: s(form, "billing_address", 1000), state_code: s(form, "state_code", 2),
    phone: s(form, "phone", 30), website: s(form, "website", 300), consent_email: form.get("consent_email") === "on", consent_whatsapp: form.get("consent_whatsapp") === "on",
  }).eq("id", accountId);
  if (error) fail("/advertiser/account", error.message);
  redirect("/advertiser/account?saved=1");
}
