"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireNewsroom } from "@/lib/auth";

export async function reviewApplication(form: FormData) {
  const { db, uid } = await requireNewsroom("reporters.manage");
  const id = String(form.get("id"));
  const decision = String(form.get("decision"));
  let photoUrl: string | null = null;
  if (decision === "approve" && form.get("use_photo") === "on") {
    // Copy the applicant's private photo into the public media bucket for the ID card / verification page
    const { data: app } = await db.from("reporter_applications").select("user_id").eq("id", id).single();
    const { data: doc } = await db.from("reporter_documents").select("storage_path,mime").eq("user_id", app?.user_id ?? "").eq("kind", "photo")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (doc && /^image\/(jpeg|png|webp)$/.test(doc.mime ?? "")) {
      const { data: blob } = await db.storage.from("reporter-docs").download(doc.storage_path);
      if (blob) {
        const path = `${uid}/reporters/${app!.user_id}-${Date.now()}.${doc.mime!.split("/")[1]}`;
        const { error } = await db.storage.from("media").upload(path, blob, { contentType: doc.mime!, cacheControl: "31536000" });
        if (!error) photoUrl = db.storage.from("media").getPublicUrl(path).data.publicUrl;
      }
    }
  }
  const { error } = await db.rpc("review_reporter_application", {
    p_app: id, p_decision: decision, p_note: String(form.get("note") ?? "") || null,
    p_role: String(form.get("role") ?? "") || null, p_months: Number(form.get("months") ?? 12), p_photo_url: photoUrl,
  });
  if (error) redirect(`/newsroom/reporters/${id}?error=${encodeURIComponent(error.message)}`);
  revalidatePath("/newsroom/reporters");
  redirect(`/newsroom/reporters?done=${decision}`);
}

export async function renewCard(form: FormData) {
  const { db } = await requireNewsroom("reporters.manage");
  const { error } = await db.rpc("renew_reporter_card", { p_card: String(form.get("id")), p_months: Number(form.get("months") ?? 12) });
  if (error) redirect(`/newsroom/reporters?tab=cards&error=${encodeURIComponent(error.message)}`);
  revalidatePath("/newsroom/reporters");
}

export async function revokeCard(form: FormData) {
  const { db } = await requireNewsroom("reporters.manage");
  const { error } = await db.rpc("revoke_reporter_card", { p_card: String(form.get("id")), p_reason: String(form.get("reason") ?? "") });
  if (error) redirect(`/newsroom/reporters?tab=cards&error=${encodeURIComponent(error.message)}`);
  revalidatePath("/newsroom/reporters");
}
