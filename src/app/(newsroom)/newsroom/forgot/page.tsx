"use client";
import Link from "next/link";
import { useActionState } from "react";
import { AuthCardClient } from "./card";
import { requestPasswordReset } from "../actions";

export default function Forgot() {
  const [state, action, pending] = useActionState(requestPasswordReset, undefined);
  return (
    <AuthCardClient title="Reset password">
      {state?.ok ? <p role="status" className="rounded bg-green-50 p-3 text-sm text-green-800">{state.ok}</p> : (
        <form action={action} className="space-y-4">
          <label className="block text-sm font-semibold">Email
            <input name="email" type="email" required autoComplete="email" className="mt-1 w-full rounded border-2 border-gray-200 px-3 py-2.5 outline-none focus:border-red" />
          </label>
          {state?.error && <p role="alert" className="text-sm text-red">{state.error}</p>}
          <button disabled={pending} className="min-h-12 w-full rounded-full bg-red font-bold text-white disabled:opacity-50">Send reset link</button>
        </form>
      )}
      <p className="mt-6 text-center text-sm"><Link href="/newsroom/login" className="underline">Back to sign in</Link></p>
    </AuthCardClient>
  );
}
