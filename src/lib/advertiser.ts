import "server-only";
import { redirect } from "next/navigation";
import { requireSignedIn } from "./auth";

/** Advertiser portal pages: signed in and linked to a client account (else go to signup). */
export async function requireAdvertiser() {
  const s = await requireSignedIn();
  const { data } = await s.db.from("account_users").select("account_id, account:crm_accounts(*)").eq("user_id", s.uid).limit(1).maybeSingle();
  if (!data) redirect("/advertiser/signup");
  const account = data.account as unknown as {
    id: string; name: string; gstin: string | null; billing_address: string | null; state_code: string | null; phone: string | null;
    email: string | null; website: string | null; consent_email: boolean; consent_whatsapp: boolean;
  };
  return { ...s, accountId: data.account_id as string, account };
}
