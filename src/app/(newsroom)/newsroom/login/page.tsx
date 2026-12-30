import Image from "next/image";
import { LoginForms } from "@/components/newsroom/LoginForms";
import { isSupabaseConfigured } from "@/lib/env";
import { getSession } from "@/lib/auth";
import { signOut } from "../actions";
export const dynamic = "force-dynamic";

export default async function Login({ searchParams }: { searchParams: Promise<{ pending?: string }> }) {
  const { pending } = await searchParams;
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
        ) : <LoginForms />}
      </div>
    </main>
  );
}
