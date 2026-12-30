import type { Metadata } from "next";
import { publicClient } from "@/lib/supabase/public";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: "Unsubscribe", robots: { index: false } };

export default async function Unsubscribe({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<{ token?: string }> }) {
  const { lang } = await params;
  const { token } = await searchParams;
  const ok = token && /^[0-9a-f-]{36}$/i.test(token) ? (await publicClient()?.rpc("unsubscribe_newsletter", { p_token: token }))?.data === true : false;
  return <p className="py-16 text-center text-lg">{ok ? `✓ ${t(lang).unsubscribed}` : "This link is not valid or has already been used."}</p>;
}
