// What the four SLASH AI agents can do. This file is shared with the browser, so it holds only
// labels and form fields; prompts, schemas and model calls live in server-only files.

export type AgentId = "newsroom" | "language_media" | "editor" | "growth";

export type Field =
  | { name: string; label: string; kind: "text" | "textarea"; placeholder?: string; required?: boolean }
  | { name: string; label: string; kind: "language" }
  | { name: string; label: string; kind: "select"; options: [string, string][] };

export type TaskMeta = {
  id: string;
  agent: AgentId;
  label: string;
  hint: string;
  /** "article": runs on one story (from the story page). "desk": runs from the AI Desk with its own inputs. */
  scope: "article" | "desk";
  fields: Field[];
  /** Extra permission needed besides ai.use; any one of the list is enough. */
  anyOf?: string[];
  /** What the user can do with the result in one click. */
  apply?: "create_draft" | "apply_seo" | "create_translation";
};

export const AGENTS: { id: AgentId; name: string; hindi: string; icon: string; blurb: string }[] = [
  { id: "newsroom", name: "Newsroom Agent", hindi: "न्यूज़रूम एजेंट", icon: "📡",
    blurb: "Trends and sources, story ideas, rough notes to a full story, headlines and SEO." },
  { id: "language_media", name: "Language & Media Agent", hindi: "भाषा और मीडिया एजेंट", icon: "🎙️",
    blurb: "All eight editions, Reels and YouTube scripts, voice bulletins." },
  { id: "editor", name: "Editor Agent", hindi: "संपादक एजेंट", icon: "🛡️",
    blurb: "Fact-check, legal risk flags, copy edit and a review recommendation." },
  { id: "growth", name: "Growth Agent", hindi: "ग्रोथ एजेंट", icon: "📈",
    blurb: "Social and WhatsApp posts, push alerts, readership report and ad copy." },
];

const ARTICLE_TYPE_OPTIONS: [string, string][] = [
  ["news", "News"], ["ground_report", "Ground report"], ["breaking", "Breaking"], ["explainer", "Explainer"],
  ["interview", "Interview"], ["opinion", "Opinion"],
];

export const TASKS: TaskMeta[] = [
  // ---------------- Newsroom Agent ----------------
  { id: "trend_scan", agent: "newsroom", scope: "desk", label: "Trend & source scan",
    hint: "Reads the last 48 hours of news for a place or topic and suggests stories we have not covered yet.",
    fields: [
      { name: "topic", label: "District, place or topic", kind: "text", placeholder: "Bettiah / West Champaran, बाढ़, मंडी भाव…", required: true },
      { name: "language", label: "Edition", kind: "language" },
    ] },
  { id: "draft_to_article", agent: "newsroom", scope: "desk", label: "Notes → full story", apply: "create_draft",
    anyOf: ["articles.create"],
    hint: "Paste a reporter's rough notes, WhatsApp message or voice transcript (any language). Get a structured draft.",
    fields: [
      { name: "notes", label: "Reporter notes / facts", kind: "textarea", required: true,
        placeholder: "Who, what, where, when; quotes with names; numbers with their source…" },
      { name: "language", label: "Write the story in", kind: "language" },
      { name: "article_type", label: "Story type", kind: "select", options: ARTICLE_TYPE_OPTIONS },
    ] },
  { id: "headline_seo", agent: "newsroom", scope: "article", label: "Headlines & SEO", apply: "apply_seo",
    hint: "Five headline options, SEO title and description, tags and search keywords.", fields: [] },

  // ---------------- Language & Media Agent ----------------
  { id: "translate", agent: "language_media", scope: "article", label: "Translate to another edition", apply: "create_translation",
    anyOf: ["articles.create"],
    hint: "Natural rewrite (not word-for-word) in Bhojpuri, Maithili, Magahi, Angika, Bajjika, Hindi, English or Urdu.",
    fields: [{ name: "language", label: "Target edition", kind: "language" }] },
  { id: "video_script", agent: "language_media", scope: "article", label: "Reel / YouTube script",
    hint: "Scene-by-scene video script with on-screen text, voice-over, title, description and hashtags.",
    fields: [{ name: "format", label: "Format", kind: "select", options: [["reel_60s", "Reel / Short (60 sec)"], ["youtube_3min", "YouTube explainer (3 min)"]] }] },
  { id: "voice_bulletin", agent: "language_media", scope: "article", label: "Voice bulletin",
    hint: "A spoken news-bulletin script for audio, podcast or WhatsApp voice notes.",
    fields: [{ name: "language", label: "Bulletin language", kind: "language" }] },

  // ---------------- Editor Agent ----------------
  { id: "fact_check", agent: "editor", scope: "article", label: "Fact-check & legal risk",
    hint: "Lists every claim that needs a source, flags defamation, victim/minor identity, communal and contempt risks, and recommends approve or changes.",
    fields: [] },
  { id: "copy_edit", agent: "editor", scope: "article", label: "Copy edit",
    hint: "Spelling, grammar, style and clarity fixes, shown as original → suggestion so the editor decides.", fields: [] },

  // ---------------- Growth Agent ----------------
  { id: "social_pack", agent: "growth", scope: "article", label: "Social & WhatsApp pack",
    hint: "Facebook, X, Instagram, WhatsApp channel text and a push notification for this story.", fields: [] },
  { id: "performance_report", agent: "growth", scope: "desk", label: "Readership & ads report", anyOf: ["analytics.view"],
    hint: "Reads your analytics and tells you what worked, which districts are under-covered and where ad slots will sell.",
    fields: [{ name: "days", label: "Period", kind: "select", options: [["7", "Last 7 days"], ["14", "Last 14 days"], ["30", "Last 30 days"]] }] },
  { id: "ad_copy", agent: "growth", scope: "desk", label: "Local advertiser copy", anyOf: ["ads.manage", "crm.manage"],
    hint: "Sponsored-post text, banner lines and a WhatsApp pitch for a local business. Always labelled as sponsored.",
    fields: [
      { name: "business", label: "Business name & type", kind: "text", required: true, placeholder: "Sharma Electronics, Bettiah — mobile & TV shop" },
      { name: "offer", label: "Offer / message", kind: "textarea", required: true, placeholder: "Makar Sankranti sale, 20% off on LED TVs till 15 Jan" },
      { name: "language", label: "Language", kind: "language" },
    ] },
];

export const taskById = (id: string) => TASKS.find((t) => t.id === id);

/** Tasks the user may run, given their permissions. */
export function tasksFor(perms: Set<string>, scope?: TaskMeta["scope"]) {
  if (!perms.has("ai.use")) return [];
  return TASKS.filter((t) => (!scope || t.scope === scope) && (!t.anyOf || t.anyOf.some((p) => perms.has(p))));
}
