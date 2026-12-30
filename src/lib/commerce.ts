// Shared constants and money helpers for Phase 5 (CRM, ads, finance). Money is integer paise everywhere.

export const STAGES = [
  ["new", "New lead"], ["contacted", "Contacted"], ["qualified", "Qualified"], ["proposal_sent", "Proposal sent"],
  ["negotiation", "Negotiation"], ["won", "Won"], ["lost", "Lost"],
] as const;

export const MODULES = [
  ["advertising", "Advertising client"], ["business", "Business lead"], ["partnership", "Corporate partnership"],
  ["sponsorship", "Sponsorship enquiry"], ["agency", "Agency"], ["subscription", "Subscriber"], ["membership", "Membership"],
  ["event", "Event partner"], ["institutional", "Institutional client"], ["contributor", "Contributor enquiry"],
] as const;

export const SOURCES = [
  ["website", "Website"], ["advertiser_portal", "Advertiser portal"], ["referral", "Referral"], ["phone", "Phone call"],
  ["whatsapp", "WhatsApp"], ["walk_in", "Walk-in"], ["social", "Social media"], ["event", "Event"], ["email", "Email"], ["other", "Other"],
] as const;

export const ACCOUNT_TYPES = [
  ["advertiser", "Advertiser"], ["agency", "Agency"], ["corporate_partner", "Corporate partner"], ["sponsor", "Sponsor"],
  ["institution", "Institution"], ["event_partner", "Event partner"], ["subscriber", "Subscriber"], ["member", "Member"],
  ["contributor", "Contributor"], ["other", "Other"],
] as const;

export const ACTIVITY_KINDS = [["note", "Note"], ["call", "Call"], ["whatsapp", "WhatsApp"], ["email", "Email"], ["meeting", "Meeting"], ["proposal", "Proposal"]] as const;

export const SLOTS = [
  ["homepage_banner", "Homepage banner", "1200×300"], ["leaderboard", "Header leaderboard", "970×90 / 728×90"],
  ["sidebar", "Sidebar / in-article box", "300×250"], ["article_inline", "Inside article", "728×250"],
  ["mobile_sticky", "Mobile sticky bar", "320×50"], ["video", "Video ad", "16:9 MP4"],
  ["native", "Native (headline + image)", "1200×675"], ["newsletter", "Newsletter sponsorship", "600×200"],
] as const;

export const PRICING_MODELS = [
  ["fixed", "Fixed (per day / month)"], ["cpm", "CPM (per 1,000 views)"], ["cpc", "CPC (per click)"],
  ["sponsorship", "Sponsorship package"], ["sponsored_content", "Sponsored content"], ["annual", "Annual contract"],
] as const;

export const CAMPAIGN_STATUS: Record<string, string> = {
  draft: "bg-gray-200 text-gray-800", pending_approval: "bg-amber-100 text-amber-800", active: "bg-emerald-100 text-emerald-800",
  paused: "bg-blue-100 text-blue-800", completed: "bg-gray-100 text-gray-500", rejected: "bg-red text-white",
};

export const DOC_TYPES = [["quotation", "Quotation"], ["proforma", "Proforma invoice"], ["tax_invoice", "Tax invoice"]] as const;
export const DOC_STATUS: Record<string, string> = {
  draft: "bg-gray-200 text-gray-800", sent: "bg-blue-100 text-blue-800", accepted: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red text-white", partially_paid: "bg-amber-100 text-amber-800", paid: "bg-emerald-600 text-white", cancelled: "bg-gray-100 text-gray-500",
};

export const REVENUE_SOURCES = [
  ["direct_ads", "Direct advertisements"], ["programmatic", "Programmatic ads"], ["sponsored_content", "Sponsored content"],
  ["subscriptions", "Subscriptions"], ["events", "Events"], ["partnerships", "Corporate partnerships"], ["syndication", "Content syndication"],
  ["newsletter", "Newsletter sponsorship"], ["brand_collab", "Brand collaborations"], ["other", "Other"],
] as const;

export const EXPENSE_CATEGORIES = [
  ["salaries", "Salaries"], ["rent", "Rent"], ["travel", "Travel"], ["equipment", "Equipment"], ["software", "Software & hosting"],
  ["marketing", "Marketing"], ["production", "Production"], ["commission", "Commission"], ["utilities", "Utilities"], ["legal", "Legal & compliance"], ["other", "Other"],
] as const;

export const PAY_IN_METHODS = [["upi", "UPI"], ["bank_transfer", "Bank transfer (NEFT/RTGS/IMPS)"], ["cheque", "Cheque"], ["cash", "Cash"], ["card", "Card"], ["other", "Other"]] as const;

// GST state codes (place of supply)
export const GST_STATES: [string, string][] = [
  ["10", "Bihar"], ["20", "Jharkhand"], ["09", "Uttar Pradesh"], ["19", "West Bengal"], ["07", "Delhi"], ["27", "Maharashtra"],
  ["06", "Haryana"], ["03", "Punjab"], ["08", "Rajasthan"], ["23", "Madhya Pradesh"], ["24", "Gujarat"], ["29", "Karnataka"],
  ["33", "Tamil Nadu"], ["36", "Telangana"], ["37", "Andhra Pradesh"], ["32", "Kerala"], ["21", "Odisha"], ["22", "Chhattisgarh"],
  ["18", "Assam"], ["05", "Uttarakhand"], ["02", "Himachal Pradesh"], ["01", "Jammu & Kashmir"], ["30", "Goa"], ["04", "Chandigarh"],
  ["11", "Sikkim"], ["12", "Arunachal Pradesh"], ["13", "Nagaland"], ["14", "Manipur"], ["15", "Mizoram"], ["16", "Tripura"], ["17", "Meghalaya"],
  ["34", "Puducherry"], ["35", "Andaman & Nicobar"], ["38", "Ladakh"], ["26", "Dadra & Nagar Haveli and Daman & Diu"], ["31", "Lakshadweep"],
];
export const stateName = (code?: string | null) => GST_STATES.find(([c]) => c === code)?.[1] ?? code ?? "—";

/** ₹1,23,456.78 from paise */
export const rupees = (paise: number | string | null | undefined) =>
  `₹${(Number(paise ?? 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** "1,250.50" → 125050 paise. Returns NaN for bad input. */
export function toPaise(v: FormDataEntryValue | null | undefined): number {
  const n = Number(String(v ?? "").replace(/[₹,\s]/g, ""));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : NaN;
}

export const label = (list: readonly (readonly [string, string, ...string[]])[], key?: string | null) =>
  list.find(([k]) => k === key)?.[1] ?? key ?? "—";

export type RateCard = { currency: string; gst_rate: number; slots: Record<string, { per_day_paise: number; cpm_paise: number }> };

/** Rough estimate shown to advertisers: per-day rate × days for each slot (before GST). 0 = price on request. */
export function estimate(card: RateCard | null, slots: string[], days: number) {
  if (!card || days <= 0) return { net: 0, gst: 0, total: 0, onRequest: true };
  let net = 0, onRequest = false;
  for (const s of slots) { const r = card.slots?.[s]?.per_day_paise ?? 0; if (!r) onRequest = true; net += r * days; }
  const gst = Math.round(net * (card.gst_rate ?? 18) / 100);
  return { net, gst, total: net + gst, onRequest: onRequest || slots.length === 0 };
}

export const ist = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
export const istDateTime = (d: string | Date) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export function csv(rows: (string | number | null | undefined)[][]) {
  return "\uFEFF" + rows.map((r) => r.map((c) => {
    let s = String(c ?? "");
    if (/^[=+\-@\t]/.test(s)) s = `'${s}`; // no formula injection in Excel
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");
}
