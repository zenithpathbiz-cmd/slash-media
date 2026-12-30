import Image from "next/image";
import { publicClient } from "@/lib/supabase/public";

export const dynamic = "force-dynamic";
export const metadata = { title: "Verify a SLASH reporter", robots: { index: false, follow: false } };

type Row = { card_number: string; full_name: string; role_name: string; district: Record<string, string> | null; languages: string[];
  photo_url: string | null; issued_at: string; expires_at: string; state: string };

const STATE: Record<string, [string, string, string]> = {
  valid: ["bg-emerald-600", "✓ Valid SLASH reporter", "✓ मान्य SLASH रिपोर्टर"],
  expired: ["bg-amber-500", "Card expired", "कार्ड की अवधि समाप्त"],
  revoked: ["bg-red", "Card revoked — not a SLASH reporter", "कार्ड रद्द — SLASH रिपोर्टर नहीं"],
  suspended: ["bg-red", "Account suspended", "खाता निलंबित"],
};

export default async function Verify({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const db = publicClient();
  const { data } = db && /^[0-9a-f]{32}$/i.test(token) ? await db.rpc("verify_reporter", { p_token: token }) : { data: null };
  const r = (data as Row[] | null)?.[0];
  const d = (s: string) => new Date(s).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
  return (
    <main className="mx-auto max-w-md p-4">
      <div className="mb-6 flex justify-center"><Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="h-12 w-auto" priority /></div>
      {!r ? (
        <div className="rounded-lg border-t-8 border-red bg-white p-6 text-center shadow-xl">
          <p className="text-xl font-black text-red">Not found · नहीं मिला</p>
          <p className="mt-2 text-gray-600">This code does not match any SLASH ID card. The card may be fake. Please report it to SLASH.</p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg bg-white shadow-xl">
          <p className={`${STATE[r.state][0]} p-4 text-center text-lg font-black text-white`}>{STATE[r.state][1]}<br /><span className="text-base">{STATE[r.state][2]}</span></p>
          <div className="flex gap-4 p-5">
            <div className="relative h-32 w-24 shrink-0 overflow-hidden rounded border-2 border-ink bg-soft">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {r.photo_url ? <img src={r.photo_url} alt={r.full_name} className="size-full object-cover" /> : null}
            </div>
            <dl className="text-sm">
              <dt className="text-gray-500">Name</dt><dd className="text-lg font-black">{r.full_name}</dd>
              <dt className="mt-1 text-gray-500">Role</dt><dd className="font-bold">{r.role_name}</dd>
              <dt className="mt-1 text-gray-500">ID No.</dt><dd className="font-mono">{r.card_number}</dd>
              <dt className="mt-1 text-gray-500">Area</dt><dd>{r.district?.hi ?? "—"} {r.district?.en ? `(${r.district.en})` : ""}</dd>
              <dt className="mt-1 text-gray-500">Valid</dt><dd>{d(r.issued_at)} – {d(r.expires_at)}</dd>
            </dl>
          </div>
          <p className="border-t p-4 text-xs text-gray-500">Check that the face matches the person in front of you. SLASH reporters never ask for money to publish or drop a story. Report misuse to the SLASH newsroom.</p>
        </div>
      )}
    </main>
  );
}
