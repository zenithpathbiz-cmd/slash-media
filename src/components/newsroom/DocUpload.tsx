"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";

/** Uploads a private document to reporter-docs/<uid>/… and registers it. Never public. */
export function DocUpload({ uid, kind, label, done, disabled, onUploaded }: {
  uid: string; kind: string; label: string; done?: boolean; disabled?: boolean; onUploaded?: (path: string) => void;
}) {
  const router = useRouter();
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <label className={`flex min-h-12 items-center justify-between gap-2 rounded border-2 px-3 py-2 ${done ? "border-emerald-500 bg-emerald-50" : "border-dashed border-gray-300"} ${disabled ? "opacity-50" : "cursor-pointer hover:border-red"}`}>
      <span className="text-sm font-semibold">{done ? "✓ " : "+ "}{label}</span>
      <span className="text-xs text-gray-500">{msg ?? (done ? "Uploaded — tap to replace" : "Photo or PDF, max 10 MB")}</span>
      <input type="file" hidden disabled={disabled} accept="image/jpeg,image/png,image/webp,application/pdf" capture={kind === "photo" ? "user" : undefined}
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          if (file.size > 10 * 1024 * 1024) { setMsg("File is over 10 MB"); return; }
          setMsg("Uploading…");
          const db = browserClient();
          const ext = (file.name.split(".").pop() ?? "bin").replace(/[^a-z0-9]/gi, "").slice(0, 5).toLowerCase();
          const path = `${uid}/${kind}-${Date.now()}.${ext}`;
          const { error } = await db.storage.from("reporter-docs").upload(path, file, { contentType: file.type });
          if (error) { setMsg(error.message); return; }
          const { error: e2 } = await db.from("reporter_documents").insert({ user_id: uid, kind, storage_path: path, mime: file.type, size_bytes: file.size });
          if (e2) { setMsg(e2.message); return; }
          setMsg("Uploaded");
          onUploaded?.(path);
          router.refresh();
        }} />
    </label>
  );
}
