"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { browserClient } from "@/lib/supabase/browser";

/** Enrol an authenticator app (TOTP): show QR, confirm a 6-digit code. */
export function MfaSetup() {
  const router = useRouter();
  const [factor, setFactor] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function start() {
    setBusy(true); setError(null);
    const db = browserClient();
    // Remove any half-finished enrolment first
    const { data: list } = await db.auth.mfa.listFactors();
    for (const f of list?.all ?? []) if (f.status === "unverified") await db.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await db.auth.mfa.enroll({ factorType: "totp", friendlyName: `SLASH ${new Date().toISOString().slice(0, 10)}` });
    setBusy(false);
    if (error) return setError(error.message);
    setFactor({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
  }
  async function verify(form: FormData) {
    if (!factor) return;
    setBusy(true); setError(null);
    const { error } = await browserClient().auth.mfa.challengeAndVerify({ factorId: factor.id, code: String(form.get("code") ?? "").replace(/\s/g, "") });
    setBusy(false);
    if (error) return setError("That code didn't work. Check your phone's time is correct and try the newest code.");
    router.replace("/newsroom"); router.refresh();
  }

  if (!factor) return (
    <div className="space-y-4 text-sm">
      <p>Install an authenticator app on your phone (Google Authenticator, Microsoft Authenticator or Authy), then continue.</p>
      {error && <p role="alert" className="text-red">{error}</p>}
      <button onClick={start} disabled={busy} className="min-h-12 w-full rounded-full bg-red font-bold text-white disabled:opacity-50">{busy ? "…" : "Set up authenticator"}</button>
    </div>
  );
  return (
    <form action={verify} className="space-y-4 text-sm">
      <p>1. Scan this QR code with your authenticator app.</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={factor.qr} alt="QR code for your authenticator app" className="mx-auto size-48 rounded border p-2" />
      <p className="text-center text-xs text-gray-500">Can&apos;t scan? Enter this key: <code className="select-all break-all font-mono">{factor.secret}</code></p>
      <label className="block font-semibold">2. Enter the 6-digit code
        <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required autoFocus
          className="mt-1 w-full rounded border-2 border-gray-200 px-3 py-3 text-center font-mono text-2xl tracking-[0.4em] outline-none focus:border-red" />
      </label>
      {error && <p role="alert" className="text-red">{error}</p>}
      <button disabled={busy} className="min-h-12 w-full rounded-full bg-red font-bold text-white disabled:opacity-50">{busy ? "Checking…" : "Turn on two-step verification"}</button>
    </form>
  );
}

/** Second step at sign-in for users who already have an authenticator. */
export function MfaVerify() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function verify(form: FormData) {
    setBusy(true); setError(null);
    const db = browserClient();
    const { data } = await db.auth.mfa.listFactors();
    const f = data?.totp.find((x) => x.status === "verified");
    if (!f) { setBusy(false); router.replace("/newsroom/security?setup=1"); return; }
    const { error } = await db.auth.mfa.challengeAndVerify({ factorId: f.id, code: String(form.get("code") ?? "").replace(/\s/g, "") });
    setBusy(false);
    if (error) return setError("Incorrect code. Try the newest code from your app.");
    router.replace("/newsroom"); router.refresh();
  }
  return (
    <form action={verify} className="space-y-4 text-sm">
      <p>Open your authenticator app and enter the 6-digit code for SLASH.</p>
      <input name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" required autoFocus aria-label="Verification code"
        className="w-full rounded border-2 border-gray-200 px-3 py-3 text-center font-mono text-2xl tracking-[0.4em] outline-none focus:border-red" />
      {error && <p role="alert" className="text-red">{error}</p>}
      <button disabled={busy} className="min-h-12 w-full rounded-full bg-red font-bold text-white disabled:opacity-50">{busy ? "Checking…" : "Verify"}</button>
    </form>
  );
}
