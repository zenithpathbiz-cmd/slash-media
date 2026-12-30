"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireNewsroom } from "@/lib/auth";
import { toPaise } from "@/lib/commerce";

const s = (f: FormData, k: string, max = 500) => String(f.get(k) ?? "").trim().slice(0, max) || null;
const fail = (path: string, msg: string): never => redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg.replace(/^.*?:\s*/, ""))}`);
const istIso = (v: string | null) => (v ? new Date(`${v}:00+05:30`).toISOString() : null);

export async function createLead(form: FormData) {
  const { db, uid } = await requireNewsroom("crm.manage");
  const value = toPaise(form.get("value"));
  const { data, error } = await db.from("crm_leads").insert({
    title: s(form, "title", 200), module: s(form, "module"), source: s(form, "source"), account_id: s(form, "account_id"),
    contact_name: s(form, "contact_name", 160), contact_phone: s(form, "contact_phone", 30), contact_email: s(form, "contact_email", 200),
    value_paise: Number.isNaN(value) ? 0 : value, owner_id: s(form, "owner_id") ?? uid, next_follow_up_at: istIso(s(form, "next_follow_up_at")),
    notes: s(form, "notes", 4000),
  }).select("id").single();
  if (error) fail("/newsroom/crm", error.message);
  redirect(`/newsroom/crm/leads/${data!.id}`);
}

export async function updateLead(form: FormData) {
  const { db } = await requireNewsroom("crm.manage");
  const id = String(form.get("id"));
  const value = toPaise(form.get("value"));
  const { error } = await db.from("crm_leads").update({
    title: s(form, "title", 200), stage: s(form, "stage"), module: s(form, "module"), source: s(form, "source"),
    account_id: s(form, "account_id"), owner_id: s(form, "owner_id"), value_paise: Number.isNaN(value) ? 0 : value,
    contact_name: s(form, "contact_name", 160), contact_phone: s(form, "contact_phone", 30), contact_email: s(form, "contact_email", 200),
    next_follow_up_at: istIso(s(form, "next_follow_up_at")), lost_reason: s(form, "lost_reason"), notes: s(form, "notes", 4000),
  }).eq("id", id);
  if (error) fail(`/newsroom/crm/leads/${id}`, error.message);
  revalidatePath(`/newsroom/crm/leads/${id}`);
  revalidatePath("/newsroom/crm");
}

export async function moveLead(form: FormData) {
  const { db } = await requireNewsroom("crm.manage");
  const stage = String(form.get("stage"));
  if (stage === "lost") redirect(`/newsroom/crm/leads/${form.get("id")}?lost=1`);
  const { error } = await db.from("crm_leads").update({ stage }).eq("id", String(form.get("id")));
  if (error) fail("/newsroom/crm", error.message);
  revalidatePath("/newsroom/crm");
}

export async function addActivity(form: FormData) {
  const { db, uid } = await requireNewsroom("crm.manage");
  const lead = s(form, "lead_id"), account = s(form, "account_id");
  const { error } = await db.from("crm_activities").insert({ lead_id: lead, account_id: account, kind: s(form, "kind"), body: s(form, "body", 4000), created_by: uid });
  const back = lead ? `/newsroom/crm/leads/${lead}` : `/newsroom/crm/accounts/${account}`;
  if (error) fail(back, error.message);
  const follow = s(form, "next_follow_up_at");
  if (lead && follow) await db.from("crm_leads").update({ next_follow_up_at: istIso(follow) }).eq("id", lead);
  revalidatePath(back);
}

function accountRow(form: FormData) {
  return {
    name: s(form, "name", 200), account_type: s(form, "account_type"), gstin: s(form, "gstin", 15)?.toUpperCase() ?? null,
    pan: s(form, "pan", 10)?.toUpperCase() ?? null, billing_address: s(form, "billing_address", 1000), state_code: s(form, "state_code", 2),
    email: s(form, "email", 200), phone: s(form, "phone", 30), website: s(form, "website", 300), account_manager: s(form, "account_manager"),
    consent_email: form.get("consent_email") === "on", consent_whatsapp: form.get("consent_whatsapp") === "on", notes: s(form, "notes", 4000),
  };
}

export async function createAccount(form: FormData) {
  const { db } = await requireNewsroom("crm.manage");
  const { data, error } = await db.from("crm_accounts").insert(accountRow(form)).select("id").single();
  if (error) fail("/newsroom/crm?tab=accounts", error.message);
  const lead = s(form, "lead_id");
  if (lead) await db.from("crm_leads").update({ account_id: data!.id }).eq("id", lead);
  redirect(`/newsroom/crm/accounts/${data!.id}`);
}

export async function updateAccount(form: FormData) {
  const { db } = await requireNewsroom("crm.manage");
  const id = String(form.get("id"));
  const { error } = await db.from("crm_accounts").update(accountRow(form)).eq("id", id);
  if (error) fail(`/newsroom/crm/accounts/${id}`, error.message);
  revalidatePath(`/newsroom/crm/accounts/${id}`);
}

export async function addContact(form: FormData) {
  const { db } = await requireNewsroom("crm.manage");
  const account = String(form.get("account_id"));
  const { error } = await db.from("crm_contacts").insert({
    account_id: account, name: s(form, "name", 160), designation: s(form, "designation", 120), email: s(form, "email", 200),
    phone: s(form, "phone", 30), consent_email: form.get("consent_email") === "on", consent_whatsapp: form.get("consent_whatsapp") === "on",
  });
  if (error) fail(`/newsroom/crm/accounts/${account}`, error.message);
  revalidatePath(`/newsroom/crm/accounts/${account}`);
}

export async function replyTicket(form: FormData) {
  const { db, uid } = await requireNewsroom("crm.manage");
  const account = String(form.get("account_id"));
  const ticket = String(form.get("ticket_id"));
  const { error } = await db.from("ticket_messages").insert({ ticket_id: ticket, body: s(form, "body", 4000), created_by: uid });
  if (error) fail(`/newsroom/crm/accounts/${account}`, error.message);
  const status = s(form, "status");
  if (status) await db.from("support_tickets").update({ status }).eq("id", ticket);
  revalidatePath(`/newsroom/crm/accounts/${account}`);
}

export async function quoteFromLead(form: FormData) {
  const { db } = await requireNewsroom("finance.manage");
  const lead = String(form.get("lead_id"));
  const { data: l } = await db.from("crm_leads").select("account_id,title,value_paise").eq("id", lead).single();
  if (!l?.account_id) fail(`/newsroom/crm/leads/${lead}`, "Link this lead to a client account first");
  const { data, error } = await db.from("invoices").insert({ doc_type: "quotation", account_id: l!.account_id, lead_id: lead }).select("id").single();
  if (error) fail(`/newsroom/crm/leads/${lead}`, error.message);
  if (l!.value_paise > 0) await db.from("invoice_items").insert({ invoice_id: data!.id, description: l!.title, rate_paise: l!.value_paise });
  await db.from("crm_leads").update({ stage: "proposal_sent" }).eq("id", lead).in("stage", ["new", "contacted", "qualified"]);
  redirect(`/newsroom/finance/invoices/${data!.id}`);
}
