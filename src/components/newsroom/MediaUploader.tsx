"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";

async function sha256(file: File) {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
function dims(file: File): Promise<{ width: number; height: number } | null> {
  return new Promise((res) => { const img = new Image(); img.onload = () => res({ width: img.naturalWidth, height: img.naturalHeight }); img.onerror = () => res(null); img.src = URL.createObjectURL(file); });
}

export function MediaUploader({ uid }: { uid: string }) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <label className="cursor-pointer rounded-full bg-red px-4 py-2 text-sm font-bold text-white">
      + Upload images
      <input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple hidden onChange={async (e) => {
        const files = Array.from(e.target.files ?? []);
        const db = browserClient();
        let added = 0, reused = 0;
        for (const file of files) {
          if (file.size > 5 * 1024 * 1024) { setMsg(`${file.name} is over 5 MB`); continue; }
          setMsg(`Uploading ${file.name}…`);
          const hash = await sha256(file);
          const { data: dupe } = await db.from("media_assets").select("id").eq("sha256", hash).limit(1).maybeSingle();
          if (dupe) { reused++; continue; }
          const path = `${uid}/${Date.now()}-${file.name.replace(/[^\w.-]+/g, "_")}`;
          const { error } = await db.storage.from("media").upload(path, file, { cacheControl: "31536000" });
          if (error) { setMsg(error.message); continue; }
          const d = await dims(file);
          await db.from("media_assets").insert({ storage_path: path, url: db.storage.from("media").getPublicUrl(path).data.publicUrl, kind: "image", mime: file.type,
            size_bytes: file.size, width: d?.width, height: d?.height, sha256: hash, title: file.name.slice(0, 200), license: "unknown", uploaded_by: uid });
          added++;
        }
        setMsg(`${added} uploaded${reused ? `, ${reused} already in the library` : ""}. Add credits and rights below.`);
        router.refresh();
      }} />
      {msg && <span className="ms-2 font-normal">{msg}</span>}
    </label>
  );
}
