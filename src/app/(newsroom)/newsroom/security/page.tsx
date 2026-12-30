import Link from "next/link";
import { AuthCard } from "@/components/newsroom/AuthCard";
import { MfaSetup } from "@/components/newsroom/MfaSetup";
import { requireSignedIn } from "@/lib/auth";
import { signOut } from "../actions";

export const dynamic = "force-dynamic";

export default async function Security({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  const { setup } = await searchParams;
  const s = await requireSignedIn();
  const { data } = await s.db.auth.mfa.listFactors();
  const verified = (data?.totp ?? []).filter((f) => f.status === "verified");
  return (
    <AuthCard title="Two-step verification">
      {setup && s.requiresMfa && (
        <p className="mb-4 rounded bg-red/10 p-3 text-sm">Your role (<strong>{s.roleName}</strong>) can publish or manage the platform, so two-step verification is required before you continue.</p>
      )}
      {verified.length > 0 ? (
        <div className="space-y-3 text-sm">
          <p className="rounded bg-green-50 p-3 text-green-800">✓ Two-step verification is on ({verified.map((f) => f.friendly_name ?? "Authenticator").join(", ")}).</p>
          {s.aal !== "aal2" ? <Link href="/newsroom/security/verify" className="block rounded-full bg-red py-3 text-center font-bold text-white">Enter code to continue</Link>
            : <Link href="/newsroom/account" className="block rounded-full bg-ink py-3 text-center font-bold text-white">Back to my account</Link>}
        </div>
      ) : <MfaSetup />}
      <form action={signOut} className="mt-6 text-center"><button className="text-xs text-gray-500 underline">Sign out</button></form>
    </AuthCard>
  );
}
