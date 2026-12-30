"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireNewsroom } from "@/lib/auth";
import { toPaise } from "@/lib/commerce";

const fail = (path: string, msg: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg.replace(/^.*?:\s*/, ""))}`);
const s = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max) || null;
const inv = (id: string) => `/newsroom/finance/invoices/${id}`;

export async function createDocument(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const { data, error } = await db.from("invoices").insert({
    doc_type: s(form, "doc_type"), account_id: s(form, "account_id"), campaign_id: s(form, "campaign_id"),
    revenue_source: s(form, "revenue_source") ?? "direct_ads", issue_date: s(form, "issue_date") ?? undefined,
  }).select("id").single();
  if (error) fail("/newsroom/finance/invoices", error.message);
  redirect(inv(data!.id));
}

export async function updateDocument(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const id = String(form.get("id"));
  const { error } = await db.from("invoices").update({
    issue_date: s(form, "issue_date"), due_date: s(form, "due_date"), valid_until: s(form, "valid_until"),
    place_of_supply: s(form, "place_of_supply", 2), revenue_source: s(form, "revenue_source"), notes: s(form, "notes", 2000), terms: s(form, "terms", 4000),
  }).eq("id", id);
  if (error) fail(inv(id), error.message);
  revalidatePath(inv(id));
}

export async function addItem(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const id = String(form.get("invoice_id"));
  const rate = toPaise(form.get("rate"));
  if (Number.isNaN(rate)) fail(inv(id), "Enter the rate in rupees, e.g. 15000");
  const { error } = await db.from("invoice_items").insert({
    invoice_id: id, description: s(form, "description"), hsn_sac: s(form, "hsn_sac", 8) ?? "998365",
    quantity: Number(form.get("quantity") ?? 1) || 1, rate_paise: rate, gst_rate: Number(form.get("gst_rate") ?? 18), position: Number(form.get("position") ?? 1),
  });
  if (error) fail(inv(id), error.message);
  revalidatePath(inv(id));
}

export async function removeItem(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const id = String(form.get("invoice_id"));
  const { error } = await db.from("invoice_items").delete().eq("id", String(form.get("item_id")));
  if (error) fail(inv(id), error.message);
  revalidatePath(inv(id));
}

export async function setDocStatus(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const id = String(form.get("id"));
  const { error } = await db.from("invoices").update({ status: s(form, "status"), cancel_reason: s(form, "reason") }).eq("id", id);
  if (error) fail(inv(id), error.message);
  revalidatePath(inv(id));
}

export async function convertDocument(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const id = String(form.get("id"));
  const { data, error } = await db.rpc("convert_invoice", { p_source: id, p_to: String(form.get("to")) });
  if (error) fail(inv(id), error.message);
  redirect(inv(data as string));
}

export async function recordPayment(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const id = String(form.get("invoice_id"));
  const amount = toPaise(form.get("amount"));
  if (Number.isNaN(amount) || amount <= 0) fail(inv(id), "Enter the amount received");
  const { error } = await db.from("payments_received").insert({
    invoice_id: id, amount_paise: amount, method: s(form, "method"), reference: s(form, "reference", 120),
    received_on: s(form, "received_on") ?? undefined, note: s(form, "note"), status: "confirmed",
  });
  if (error) fail(inv(id), error.message);
  revalidatePath(inv(id));
}

export async function reviewPayment(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const id = String(form.get("invoice_id"));
  const { error } = await db.from("payments_received").update({ status: s(form, "status"), note: s(form, "note") }).eq("id", String(form.get("payment_id")));
  if (error) fail(inv(id), error.message);
  revalidatePath(inv(id));
}

export async function addExpense(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const amount = toPaise(form.get("amount")), gst = toPaise(form.get("gst"));
  if (Number.isNaN(amount) || amount <= 0) fail("/newsroom/finance/expenses", "Enter the amount");
  const { error } = await db.from("expenses").insert({
    spent_on: s(form, "spent_on") ?? undefined, category: s(form, "category"), vendor: s(form, "vendor", 160), description: s(form, "description"),
    amount_paise: amount, gst_paise: Number.isNaN(gst) ? 0 : gst, payment_method: s(form, "payment_method"), reference: s(form, "reference", 120),
  });
  if (error) fail("/newsroom/finance/expenses", error.message);
  revalidatePath("/newsroom/finance/expenses");
  revalidatePath("/newsroom/finance");
}

export async function deleteExpense(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  await db.from("expenses").delete().eq("id", String(form.get("id")));
  revalidatePath("/newsroom/finance/expenses");
}

export async function saveBilling(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const keys = ["legal_name", "gstin", "pan", "address", "state_code", "email", "phone", "bank_name", "account_name", "account_number", "ifsc", "upi_id", "invoice_terms"];
  const value = Object.fromEntries(keys.map((k) => [k, String(form.get(k) ?? "").trim()]));
  if (value.gstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][0-9A-Z]Z[0-9A-Z]$/.test(value.gstin.toUpperCase())) fail("/newsroom/finance/settings", "GSTIN format looks wrong (15 characters, e.g. 10ABCDE1234F1Z5)");
  value.gstin = value.gstin.toUpperCase(); value.pan = value.pan.toUpperCase(); value.ifsc = value.ifsc.toUpperCase();
  const { error } = await db.from("site_settings").update({ value, updated_at: new Date().toISOString() }).eq("key", "billing");
  if (error) fail("/newsroom/finance/settings", error.message);
  redirect("/newsroom/finance/settings?saved=1");
}
