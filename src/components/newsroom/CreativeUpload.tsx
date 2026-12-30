"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";
import { SLOTS } from "@/lib/commerce";

/** Upload an ad creative image/video to the public "ads" bucket and add it to a campaign (staff or advertiser). */
export function CreativeUpload({ uid, campaignId }: { uid: string; campaignId: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const f = "mt-1 w-full rounded border-2 px-2 py-2 text-sm";
  async function submit(form: FormData) {
    setBusy(true); setMsg(null);
    const db = browserClient();
    const file = form.get("file") as File | null;
    let url: string | null = null;
    if (file && file.size) {
      if (file.size > 10 * 1024 * 1024) { setMsg("File is over 10 MB"); setBusy(false); return; }
      const ext = (file.name.split(".").pop() ?? "bin").replace(/[^a-z0-9]/gi, "").slice(0, 5).toLowerCase();
      const path = `${uid}/${campaignId}/${Date.now()}.${ext}`;
      const { error } = await db.storage.from("ads").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
      if (error) { setMsg(error.message); setBusy(false); return; }
      url = db.storage.from("ads").getPublicUrl(path).data.publicUrl;
    }
    const isVideo = file?.type.startsWith("video/");
    const { error } = await db.from("ad_creatives").insert({
      campaign_id: campaignId, slot: String(form.get("slot")), image_url: isVideo ? null : url, video_url: isVideo ? url : null,
      headline: String(form.get("headline") ?? "").trim() || null, body: String(form.get("body") ?? "").trim() || null,
      click_url: String(form.get("click_url") ?? "").trim(), alt: String(form.get("alt") ?? "").trim() || null,
    });
    setBusy(false);
    if (error) { setMsg(error.message.includes("check") ? "Add an image/video or a headline, and a link starting with https://" : error.message); return; }
    setMsg("Creative added. It will be reviewed before it goes live.");
    router.refresh();
  }
  return (
    <form action={submit} className="grid gap-2 sm:grid-cols-2">
      <label className="text-sm font-semibold">Placement<select name="slot" className={f}>{SLOTS.map(([v, n, size]) => <option key={v} value={v}>{n} ({size})</option>)}</select></label>
      <label className="text-sm font-semibold">Image or video (max 10 MB)<input type="file" name="file" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm" className={f} /></label>
      <label className="text-sm font-semibold sm:col-span-2">Link when clicked<input name="click_url" type="url" required placeholder="https://your-website.com/offer" className={f} /></label>
      <label className="text-sm font-semibold">Headline (native ads)<input name="headline" maxLength={120} className={f} /></label>
      <label className="text-sm font-semibold">Image description (for blind readers)<input name="alt" maxLength={200} className={f} /></label>
      <label className="text-sm font-semibold sm:col-span-2">Short text (native ads)<input name="body" maxLength={300} className={f} /></label>
      {msg && <p className="text-sm sm:col-span-2">{msg}</p>}
      <button disabled={busy} className="rounded-full bg-red py-2 text-sm font-bold text-white disabled:opacity-50 sm:col-span-2">{busy ? "Uploading…" : "Add creative"}</button>
    </form>
  );
}
