// Shared constants for the reporter network (Phase 4).

export const FIELD_ROLES = [
  ["reporter", "Reporter"], ["stringer", "Stringer (part-time)"], ["photojournalist", "Photojournalist"],
  ["video_journalist", "Video journalist"], ["contributor", "Contributor (drafts only)"],
] as const;

export const ID_TYPES = [
  ["aadhaar", "Aadhaar"], ["voter_id", "Voter ID (EPIC)"], ["pan", "PAN card"],
  ["driving_licence", "Driving licence"], ["passport", "Passport"], ["other", "Other government ID"],
] as const;

export const DOC_KINDS = [
  ["id_front", "ID document — front *"], ["id_back", "ID document — back"], ["photo", "Passport-size photo *"],
  ["address_proof", "Address proof"], ["portfolio", "Work sample / press clipping"],
] as const;

export const LANGUAGE_NAMES: Record<string, string> = {
  hi: "हिंदी", en: "English", ur: "اردو", bho: "भोजपुरी", mai: "मैथिली", mag: "मगही", anp: "अंगिका", bajjika: "बज्जिका",
};

export const APPLICATION_STATUS: Record<string, { label: string; tone: string }> = {
  draft: { label: "Draft", tone: "bg-gray-200 text-gray-800" },
  submitted: { label: "Waiting for review", tone: "bg-blue-100 text-blue-800" },
  needs_info: { label: "More information needed", tone: "bg-amber-100 text-amber-800" },
  approved: { label: "Approved", tone: "bg-emerald-100 text-emerald-800" },
  rejected: { label: "Not approved", tone: "bg-red text-white" },
  withdrawn: { label: "Withdrawn", tone: "bg-gray-100 text-gray-500" },
};

export const PAYMENT_KINDS = [
  ["reimbursement", "Expense reimbursement"], ["story_fee", "Story fee"], ["bonus", "Bonus"], ["other", "Other"],
] as const;

export const PAYMENT_STATUS: Record<string, string> = {
  requested: "bg-blue-100 text-blue-800", approved: "bg-amber-100 text-amber-800", paid: "bg-emerald-100 text-emerald-800",
  rejected: "bg-red text-white", cancelled: "bg-gray-100 text-gray-500",
};

export const PAY_METHODS = [["upi", "UPI"], ["bank_transfer", "Bank transfer"], ["cash", "Cash"], ["cheque", "Cheque"], ["other", "Other"]] as const;

export const TIP_TYPES = [
  ["news", "News tip"], ["civic_issue", "Civic issue"], ["investigation", "Investigation idea"], ["correction", "Correction"], ["other", "Other"],
] as const;

export const AGREEMENT_VERSION = "v1-2026-12";
export const AGREEMENT = [
  "I will report only what I have seen, heard or verified. I will never invent quotes, facts, photos or sources.",
  "I will clearly separate news from opinion and will disclose any personal or financial interest in a story.",
  "I will not take money, gifts or favours to publish, change or drop a story (no paid news), and I will never threaten or pressure anyone using my SLASH identity.",
  "I will protect confidential sources and will not reveal their identity without their consent and my editor's approval.",
  "I will respect privacy, avoid identifying victims of sexual violence and minors, and follow the law, including the IT Rules and the Press Council norms.",
  "My SLASH ID card belongs to SLASH. I will use it only for SLASH work and return it if my association ends. It can be revoked if I break this agreement.",
  "Stories I submit can be edited, translated and published by SLASH in any language edition.",
];

export const inr = (n: number) => `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
export const istDate = (d: string | Date) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "numeric", month: "short", year: "numeric" });
