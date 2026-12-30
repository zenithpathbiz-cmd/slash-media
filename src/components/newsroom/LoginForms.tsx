"use client";
import { useActionState, useState } from "react";
import { signIn, signUp } from "@/app/(newsroom)/newsroom/actions";

export function LoginForms({ portal = "newsroom" }: { portal?: "newsroom" | "advertiser" }) {
  const adv = portal === "advertiser";
  const [mode, setMode] = useState<"in" | "up">("in");
  const [inState, inAction, inPending] = useActionState(signIn, undefined);
  const [upState, upAction, upPending] = useActionState(signUp, undefined);
  const f = "mt-1 w-full rounded border-2 border-gray-200 px-3 py-2.5 outline-none focus:border-red";
  const state = mode === "in" ? inState : upState;
  return (
    <div className="mt-6">
      <div className="mb-5 grid grid-cols-2 rounded-full bg-soft p-1 text-sm font-bold">
        <button type="button" onClick={() => setMode("in")} className={`rounded-full py-2 ${mode === "in" ? "bg-ink text-white" : ""}`}>Sign in</button>
        <button type="button" onClick={() => setMode("up")} className={`rounded-full py-2 ${mode === "up" ? "bg-ink text-white" : ""}`}>{adv ? "Create account" : "Join as reporter"}</button>
      </div>
      <form action={mode === "in" ? inAction : upAction} className="space-y-4">
        {adv && <><input type="hidden" name="next" value="/advertiser" /><input type="hidden" name="portal" value="advertiser" /></>}
        {mode === "up" && <label className="block text-sm font-semibold">Full name<input name="full_name" required className={f} /></label>}
        <label className="block text-sm font-semibold">Email<input name="email" type="email" required autoComplete="email" className={f} /></label>
        <label className="block text-sm font-semibold">Password<input name="password" type="password" required minLength={mode === "up" ? 10 : 1} autoComplete={mode === "in" ? "current-password" : "new-password"} className={f} /></label>
        {state?.error && <p role="alert" className="text-sm text-red">{state.error}</p>}
        {state?.ok && <p role="status" className="text-sm text-green-700">{state.ok}</p>}
        <button disabled={inPending || upPending} className="min-h-12 w-full rounded-full bg-red font-bold text-white hover:bg-red-dark disabled:opacity-50">
          {mode === "in" ? "Sign in" : "Create account"}
        </button>
      </form>
    </div>
  );
}
