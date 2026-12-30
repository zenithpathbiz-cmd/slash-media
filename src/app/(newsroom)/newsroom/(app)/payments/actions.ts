"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireNewsroom } from "@/lib/auth";

const back = (msg: string, q = "") => redirect(`/newsroom/payments?${q}${q ? "&" : ""}error=${encodeURIComponent(msg)}`);
const opt = (v: FormDataEntryValue | null) => (v ? String(v) : null);

export async function createClaim(form: FormData) {
  const { db, uid } = await requireNewsroom("articles.create");
  const { error } = await db.from("reporter_payments").insert({
    reporter_id: uid, kind: String(form.get("kind") ?? "reimbursement"), amount: Number(form.get("amount")),
    description: String(form.get("description") ?? "").trim(), article_id: opt(form.get("article_id")),
    assignment_id: opt(form.get("assignment_id")), receipt_path: opt(form.get("receipt_path")),
  });
  if (error) back(error.message);
  revalidatePath("/newsroom/payments");
  redirect("/newsroom/payments?sent=1");
}

export async function cancelClaim(form: FormData) {
  const { db } = await requireNewsroom();
  const { error } = await db.from("reporter_payments").update({ status: "cancelled" }).eq("id", String(form.get("id")));
  if (error) back(error.message);
  revalidatePath("/newsroom/payments");
}

export async function decidePayment(form: FormData) {
  const { db } = await requireNewsroom("payments.manage");
  const to = String(form.get("to"));
  const patch: Record<string, unknown> = { status: to, review_note: opt(form.get("note")) };
  if (to === "paid") { patch.payment_method = opt(form.get("method")); patch.payment_reference = opt(form.get("reference")); }
  const { error } = await db.from("reporter_payments").update(patch).eq("id", String(form.get("id")));
  if (error) back(error.message, `status=${form.get("from") ?? ""}`);
  revalidatePath("/newsroom/payments");
}

export async function addStoryFee(form: FormData) {
  const { db } = await requireNewsroom("payments.manage");
  const { error } = await db.from("reporter_payments").insert({
    reporter_id: String(form.get("reporter_id")), kind: String(form.get("kind") ?? "story_fee"), amount: Number(form.get("amount")),
    description: String(form.get("description") ?? "").trim(), article_id: opt(form.get("article_id")), status: "approved",
  });
  if (error) back(error.message, "status=approved");
  revalidatePath("/newsroom/payments");
  redirect("/newsroom/payments?status=approved");
}
