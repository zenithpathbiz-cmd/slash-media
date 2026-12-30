import Image from "next/image";
import Link from "next/link";
import { LoginForms } from "@/components/newsroom/LoginForms";
import { isSupabaseConfigured } from "@/lib/env";
import { getSession } from "@/lib/auth";
import { signOut } from "../actions";
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ pending?: string; link?: string; signedout?: string }> }) {
  const { pending, link, signedout } = await searchParams;
  const session = pending ? await getSession() : null;
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border-t-8 border-red bg-white p-8 shadow-xl">
        <Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="mx-auto h-14 w-auto" priority />
        <h1 className="mt-6 text-center text-xl font-black uppercase tracking-wide">/ Newsroom</h1>
        {!isSupabaseConfigured ? (
          <p className="mt-6 rounded bg-red/10 p-4 text-sm">Supabase is not connected yet. Add the environment variables from <code>.env.example</code>.</p>
        ) : pending && session ? (
          <div className="mt-6 space-y-4 text-center">
            <p>You&apos;re signed in as <strong>{session.profile?.email}</strong>, but your account doesn&apos;t have newsroom access yet.</p>
            <p className="text-sm text-gray-600">Ask the Editor-in-Chief or Super Admin to assign your role.</p>
            <form action={signOut}><button className="rounded-full border-2 border-ink px-5 py-2 font-bold">Sign out</button></form>
          </div>
        ) : (
          <>
            {link === "expired" && <p role="alert" className="mt-4 rounded bg-red/10 p-3 text-sm">That link has expired or was already used. Sign in, or request a new reset link.</p>}
            {signedout === "all" && <p role="status" className="mt-4 rounded bg-green-50 p-3 text-sm text-green-800">You have been signed out on all devices.</p>}
            <LoginForms />
            <p className="mt-4 text-center text-sm"><Link href="/newsroom/forgot" className="text-gray-600 underline hover:text-red">Forgot password?</Link></p>
          </>
        )}
      </div>
    </main>
  );
}
