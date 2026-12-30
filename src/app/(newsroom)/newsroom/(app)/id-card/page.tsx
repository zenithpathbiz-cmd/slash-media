import Link from "next/link";
import { revalidatePath } from "next/cache";
import { PageTitle } from "@/components/newsroom/Shell";
import { IdCard } from "@/components/newsroom/IdCard";
import { PrintButton } from "@/components/newsroom/PrintButton";
import { requireNewsroom } from "@/lib/auth";
import { SITE_URL } from "@/lib/env";
import { qrSvg } from "@/lib/qr";
import { nowMs } from "@/lib/time";

async function requestRenewal() {
  "use server";
  const { db } = await requireNewsroom();
  await db.rpc("request_card_renewal");
  revalidatePath("/newsroom/id-card");
}

export default async function MyIdCard() {
  const { db, uid } = await requireNewsroom();
  const { data: card } = await db.from("reporter_id_cards").select("*, role:roles(name), district:geographic_locations(names)")
    .eq("user_id", uid).order("issued_at", { ascending: false }).limit(1).maybeSingle();
  if (!card) {
    return (
      <>
        <PageTitle>My ID card</PageTitle>
        <p className="rounded-lg bg-white p-8 text-center text-gray-600">You don&apos;t have a SLASH ID card yet. Cards are issued by the verification desk when a reporter application is approved.
          <Link href="/newsroom/apply" className="mt-3 block font-bold text-red underline">See my application</Link></p>
      </>
    );
  }
  const now = nowMs();
  const exp = new Date(card.expires_at).getTime();
  const state = card.status === "revoked" ? "revoked" : exp < now ? "expired" : "valid";
  const daysLeft = Math.ceil((exp - now) / 864e5);
  const verifyUrl = `${SITE_URL}/verify/${card.verify_token}`;
  return (
    <>
      <PageTitle action={<PrintButton />}>My ID card</PageTitle>
      {state !== "valid" && <p role="alert" className="mb-4 rounded bg-red/10 p-3 text-sm text-red print:hidden">This card is <strong>{state}</strong>{card.revoked_reason ? `: ${card.revoked_reason}` : ""}. Do not use it.</p>}
      {state === "valid" && daysLeft <= 30 && <p className="mb-4 rounded bg-amber-50 p-3 text-sm print:hidden">Your card expires in {daysLeft} day{daysLeft === 1 ? "" : "s"}.</p>}
      <IdCard c={{
        card_number: card.card_number, full_name: card.full_name, role_name: (card.role as { name: string } | null)?.name ?? card.role_code,
        district: (card.district as { names: Record<string, string> } | null)?.names?.hi ?? "", languages: card.languages,
        photo_url: card.photo_url, issued_at: card.issued_at, expires_at: card.expires_at, qrSvg: await qrSvg(verifyUrl), state,
      }} />
      <div className="mx-auto mt-6 max-w-md space-y-3 text-sm print:hidden">
        <p>Anyone can scan the QR code to confirm you are a SLASH reporter. The check shows only what is printed on the card. <a href={verifyUrl} target="_blank" className="font-bold text-red underline">Open verification page ↗</a></p>
        {card.status === "active" && (card.renewal_requested_at
          ? <p className="rounded bg-soft p-3">Renewal requested on {new Date(card.renewal_requested_at).toLocaleDateString("en-IN")}. The desk will extend your card.</p>
          : <form action={requestRenewal}><button className="rounded-full bg-ink px-5 py-2 font-bold text-white">Request renewal</button></form>)}
        <p className="text-xs text-gray-500">Keep your card safe. Report a lost card to your bureau so it can be revoked.</p>
      </div>
    </>
  );
}
