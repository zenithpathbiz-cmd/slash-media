"use client";
import { useState } from "react";
import { browserClient } from "@/lib/supabase/browser";
import type { Dict } from "@/lib/i18n";

export function NewsletterForm({ lang, d, compact }: { lang: string; d: Dict; compact?: boolean }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");
  async function submit(form: FormData) {
    setState("busy");
    const { error } = await browserClient().rpc("subscribe_newsletter", { p_email: String(form.get("email") ?? ""), p_language: lang });
    if (error) { setState("error"); setMsg(error.message); } else setState("done");
  }
  if (state === "done") return <p role="status" className="font-semibold text-green-700">✓ {d.subscribedMsg}</p>;
  return (
    <form action={submit}>
      <div className="flex gap-2">
        <input name="email" type="email" required placeholder={d.emailPlaceholder} aria-label={d.emailPlaceholder} dir="ltr"
          className={`min-w-0 flex-1 rounded-full border-2 px-4 py-2.5 text-ink outline-none focus:border-red ${compact ? "border-white/30 bg-white" : "border-ink"}`} />
        <button disabled={state === "busy"} className="shrink-0 rounded-full bg-red px-5 font-bold text-white hover:bg-red-dark disabled:opacity-50">{d.subscribe}</button>
      </div>
      <p className={`mt-2 text-xs ${compact ? "text-white/60" : "text-muted"}`}>{d.consent}</p>
      {state === "error" && <p role="alert" className="mt-1 text-sm text-red">{msg}</p>}
    </form>
  );
}
