import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Billing, InvoiceView } from "@/components/InvoiceDocument";

export async function loadInvoice(db: SupabaseClient, id: string) {
  const [{ data }, { data: billing }] = await Promise.all([
    db.from("invoices").select("*, account:crm_accounts(name,gstin,billing_address,state_code,email,phone), items:invoice_items(position,description,hsn_sac,quantity,rate_paise,gst_rate,amount_paise,id)").eq("id", id).maybeSingle(),
    db.from("site_settings").select("value").eq("key", "billing").maybeSingle(),
  ]);
  if (!data) return null;
  data.items = ((data.items ?? []) as { position: number }[]).sort((a, b) => a.position - b.position);
  type Item = InvoiceView["items"][number] & { id: string };
  return { inv: data as Omit<InvoiceView, "items"> & { items: Item[] } & { id: string; account_id: string; campaign_id: string | null; source_id: string | null; revenue_source: string; cancel_reason: string | null}, billing: (billing?.value ?? {}) as Billing };
}
