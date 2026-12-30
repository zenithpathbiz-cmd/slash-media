"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthCardClient } from "../forgot/card";
import { browserClient } from "@/lib/supabase/browser";

export default function Reset() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function save(form: FormData) {
    const pw = String(form.get("password") ?? "");
    if (pw.length < 10) return setError("Use at least 10 characters.");
    if (pw !== form.get("confirm")) return setError("The two passwords don't match.");
    setBusy(true); setError(null);
    const { error } = await browserClient().auth.updateUser({ password: pw });
    setBusy(false);
    if (error) return setError(error.message.includes("session") ? "This reset link has expired. Request a new one." : error.message);
    router.replace("/newsroom"); router.refresh();
  }
  const f = "mt-1 w-full rounded border-2 border-gray-200 px-3 py-2.5 outline-none focus:border-red";
  return (
    <AuthCardClient title="Choose a new password">
      <form action={save} className="space-y-4">
        <label className="block text-sm font-semibold">New password<input name="password" type="password" required minLength={10} autoComplete="new-password" className={f} /></label>
        <label className="block text-sm font-semibold">Repeat password<input name="confirm" type="password" required minLength={10} autoComplete="new-password" className={f} /></label>
        {error && <p role="alert" className="text-sm text-red">{error}</p>}
        <button disabled={busy} className="min-h-12 w-full rounded-full bg-red font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Save password"}</button>
      </form>
    </AuthCardClient>
  );
}
