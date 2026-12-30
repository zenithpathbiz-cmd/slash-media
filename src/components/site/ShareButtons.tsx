"use client";
import { useState } from "react";

export function ShareButtons({ url, title, label }: { url: string; title: string; label: string }) {
  const [copied, setCopied] = useState(false);
  const u = encodeURIComponent(url);
  const text = encodeURIComponent(title);
  const btn = "inline-flex min-h-10 items-center rounded-full border-2 border-ink px-3 text-sm font-semibold hover:border-red hover:text-red";
  return (
    <div className="flex flex-wrap items-center gap-2" aria-label={label}>
      <a className={`${btn} border-[#25D366] bg-[#25D366] text-white hover:text-white`} href={`https://wa.me/?text=${text}%20${u}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      <a className={btn} href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} target="_blank" rel="noopener noreferrer">Facebook</a>
      <a className={btn} href={`https://x.com/intent/post?url=${u}&text=${text}`} target="_blank" rel="noopener noreferrer">X</a>
      <a className={btn} href={`https://t.me/share/url?url=${u}&text=${text}`} target="_blank" rel="noopener noreferrer">Telegram</a>
      <button type="button" className={btn} onClick={async () => {
        try {
          if (navigator.share) await navigator.share({ title, url });
          else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
        } catch { /* cancelled */ }
      }}>{copied ? "✓" : "🔗"}</button>
    </div>
  );
}
