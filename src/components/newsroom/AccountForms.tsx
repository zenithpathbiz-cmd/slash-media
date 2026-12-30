"use client";
import { useActionState, useState } from "react";
import { updateMyProfile } from "@/app/(newsroom)/newsroom/actions";
import { browserClient } from "@/lib/supabase/browser";

const f = "mt-1 w-full rounded border-2 border-gray-200 px-3 py-2 outline-none focus:border-red";

export function ProfileForm({ profile }: { profile: { full_name: string | null; display_name: string | null; phone: string | null; bio: string | null } }) {
  const [state, action, pending] = useActionState(updateMyProfile, undefined);
  return (
    <form action={action} className="space-y-3 text-sm">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block font-semibold">Full name<input name="full_name" defaultValue={profile.full_name ?? ""} maxLength={120} className={f} /></label>
        <label className="block font-semibold">Byline / display name<input name="display_name" defaultValue={profile.display_name ?? ""} maxLength={120} className={f} /></label>
        <label className="block font-semibold">Phone<input name="phone" type="tel" defaultValue={profile.phone ?? ""} maxLength={20} className={f} /></label>
      </div>
      <label className="block font-semibold">Short bio<textarea name="bio" rows={3} defaultValue={profile.bio ?? ""} maxLength={1000} className={f} /></label>
      {state?.error && <p role="alert" className="text-red">{state.error}</p>}
      {state?.ok && <p role="status" className="text-green-700">{state.ok}</p>}
      <button disabled={pending} className="rounded-full bg-ink px-5 py-2 font-bold text-white hover:bg-red disabled:opacity-50">Save profile</button>
    </form>
  );
}

export function PasswordForm() {
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  async function save(form: FormData) {
    const pw = String(form.get("password") ?? "");
    if (pw.length < 10) return setMsg({ error: "Use at least 10 characters." });
    if (pw !== form.get("confirm")) return setMsg({ error: "The two passwords don't match." });
    const { error } = await browserClient().auth.updateUser({ password: pw });
    setMsg(error ? { error: error.message } : { ok: "Password changed." });
  }
  return (
    <form action={save} className="space-y-3 text-sm">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="block font-semibold">New password<input name="password" type="password" minLength={10} required autoComplete="new-password" className={f} /></label>
        <label className="block font-semibold">Repeat<input name="confirm" type="password" minLength={10} required autoComplete="new-password" className={f} /></label>
      </div>
      {msg?.error && <p role="alert" className="text-red">{msg.error}</p>}
      {msg?.ok && <p role="status" className="text-green-700">{msg.ok}</p>}
      <button className="rounded-full bg-ink px-5 py-2 font-bold text-white hover:bg-red">Change password</button>
    </form>
  );
}
