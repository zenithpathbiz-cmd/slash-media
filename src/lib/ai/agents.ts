import "server-only";
import { z } from "zod";
import type { Tier } from "./models";

/** Everything a task prompt can use. Loaded on the server with the user's own permissions. */
export type TaskContext = {
  input: Record<string, string>;
  languageName: (code: string) => string;
  article?: {
    headline: string; subheadline: string | null; summary: string | null; body: string; language_code: string;
    article_type: string; tags: string[]; byline: string | null; source_attribution: string | null;
    category: string | null; place: string | null; sources: { name: string; source_type: string; description: string | null }[];
  };
  /** Task-specific data: news items for trend_scan, analytics for performance_report. */
  data?: unknown;
};

type TaskDef = { tier: Tier; schema: z.ZodType; prompt: (c: TaskContext) => string; maxOutputTokens?: number };

// ---------------------------------------------------------------------------------------------
// House rules every agent follows
// ---------------------------------------------------------------------------------------------
export const HOUSE_RULES = `You are an AI assistant inside the newsroom of SLASH Media Network, a multilingual digital news
portal for Bihar (tagline "Many Languages. One Voice." / "भाषाएँ अनेक, आवाज़ एक।"). Editions: Bhojpuri, Maithili, Magahi,
Angika, Bajjika, Hindi, English and Urdu. A human editor reviews everything you produce; nothing you write is published
automatically.

Rules you must always follow:
1. Never invent facts, names, quotes, numbers, dates or sources. Use only what is in the material given to you.
   If something is missing, say so in the field meant for questions or gaps.
2. Keep attribution: who said it, according to whom. Write "police said", "according to the district administration".
3. Never reveal the identity of a rape/sexual-assault survivor or of a child in conflict with law or a child victim
   (BNS section 72, POCSO, JJ Act) — no name, village, school, parents' names or photo hints.
4. No communal framing: do not name the religion or caste of accused or victims unless it is the essence of the story
   and stated by an official source. Avoid inflammatory words.
5. Politically neutral. Present each side's statement in its own words; no adjectives that take sides.
6. Accused are "accused" until convicted; avoid "criminal", "culprit".
7. Write the language naturally as people in Bihar speak and read it: Bhojpuri, Maithili, Magahi, Angika and Bajjika are
   languages, not Hindi with a few words changed. Use Devanagari for them and for Hindi, Nastaliq-friendly Urdu for Urdu.
8. Plain, clear sentences. Short paragraphs. The most important fact first.`;

const article = (c: TaskContext) => {
  const a = c.article;
  if (!a) return "(no story)";
  return [
    `Edition: ${c.languageName(a.language_code)} (${a.language_code}) · Type: ${a.article_type}` +
      (a.category ? ` · Section: ${a.category}` : "") + (a.place ? ` · Place: ${a.place}` : ""),
    `Headline: ${a.headline}`,
    a.subheadline ? `Subheadline: ${a.subheadline}` : "",
    a.summary ? `Summary: ${a.summary}` : "",
    a.byline ? `Byline: ${a.byline}` : "",
    a.source_attribution ? `Source attribution: ${a.source_attribution}` : "",
    a.tags.length ? `Tags: ${a.tags.join(", ")}` : "",
    a.sources.length ? `Sources recorded by the reporter:\n${a.sources.map((s) => `- ${s.name} (${s.source_type})${s.description ? `: ${s.description}` : ""}`).join("\n")}` : "Sources recorded by the reporter: none",
    `Body (Markdown):\n"""\n${a.body.slice(0, 24000)}\n"""`,
  ].filter(Boolean).join("\n");
};

const lang = (c: TaskContext, key = "language") => {
  const code = c.input[key] || c.article?.language_code || "hi";
  return `${c.languageName(code)} (${code})`;
};

// ---------------------------------------------------------------------------------------------
// Output schemas
// ---------------------------------------------------------------------------------------------
const s = z.string();

const storyIdea = z.object({
  title: s.describe("Working headline in the requested edition"),
  angle: s.describe("What our story would add — the local Bihar angle"),
  why_now: s,
  priority: z.enum(["urgent", "high", "normal"]),
  sources_to_check: z.array(s).describe("Links or outlets from the news items that mention this"),
  first_steps: z.array(s).describe("Calls to make / documents to get, for the reporter"),
});

export const TASK_DEFS: Record<string, TaskDef> = {
  // ===================== Newsroom Agent =====================
  trend_scan: {
    tier: "fast",
    schema: z.object({
      overview: s.describe("Two or three lines on what is happening in this place/topic"),
      story_ideas: z.array(storyIdea).describe("3 to 7 ideas, most important first"),
      already_covered: z.array(s).describe("Our own recent headlines that already cover a trend"),
      watch_list: z.array(s).describe("Things to keep monitoring: hearings, meetings, weather, exams…"),
    }),
    prompt: (c) => `TASK: Trend & source monitor for "${c.input.topic}". Answer in ${lang(c)}.
Below are news items from the last 48 hours (from public news feeds) and our own recent headlines.
Group items about the same event. Suggest stories SLASH should do, with a clear local angle for Bihar readers.
Do not repeat a story we already published unless there is a real follow-up. Treat feed items as leads, not verified facts.

${JSON.stringify(c.data, null, 1).slice(0, 20000)}`,
  },

  draft_to_article: {
    tier: "smart",
    maxOutputTokens: 6000,
    schema: z.object({
      headline: s.describe("Max 110 characters"),
      subheadline: s,
      summary: s.describe("2 sentences, max 300 characters"),
      body: s.describe("Full story in Markdown: inverted pyramid, short paragraphs, ## subheads for long stories, quotes in quotation marks with attribution"),
      tags: z.array(s).describe("4 to 8 tags"),
      place: s.describe("District / block / village mentioned, or empty"),
      facts_to_verify: z.array(s).describe("Every fact, number or quote the editor must confirm before publishing"),
      missing_information: z.array(s).describe("What the reporter should still find out (who/what/when/where/why/how)"),
    }),
    prompt: (c) => `TASK: Turn the reporter's raw notes into a ${c.input.article_type || "news"} story in ${lang(c)}.
The notes can be in any language or Hinglish, may be a voice transcript and may be out of order.
Use ONLY facts in the notes. Do not add background you are not sure of. Keep every name, number and quote exactly.

Reporter notes:
"""
${(c.input.notes ?? "").slice(0, 16000)}
"""`,
  },

  headline_seo: {
    tier: "fast",
    schema: z.object({
      headlines: z.array(z.object({ text: s, style: z.enum(["straight", "local_impact", "question", "number", "search"]) }))
        .describe("Five options, each max 110 characters, accurate — no clickbait"),
      seo_title: s.describe("Max 60 characters, main keyword first"),
      seo_description: s.describe("Max 155 characters"),
      tags: z.array(s).describe("5 to 8 tags"),
      search_keywords: z.array(s).describe("What people in Bihar would type into Google, in the edition's language and in English/Roman"),
      slug_suggestion: s.describe("Short English or transliterated URL slug, words joined by hyphens"),
    }),
    prompt: (c) => `TASK: Write headline options and SEO metadata in the story's own edition (${lang(c)}).
Headlines must match what the story says — no exaggeration.

${article(c)}`,
  },

  // ===================== Language & Media Agent =====================
  translate: {
    tier: "smart",
    maxOutputTokens: 8000,
    schema: z.object({
      headline: s, subheadline: s, summary: s,
      body: s.describe("Full translated story in Markdown, same structure and every fact kept"),
      tags: z.array(s),
      translator_notes: z.array(s).describe("Words that were hard to translate, names spelt differently, things a language editor should check"),
    }),
    prompt: (c) => `TASK: Prepare the ${lang(c)} edition of this story.
Rewrite it the way a native ${c.languageName(c.input.language)} journalist would write it — not word-for-word.
Keep every fact, number, name, quote (translated, still attributed) and the Markdown structure (headings, lists, links, images).
Keep proper nouns recognisable. Do not add or drop information.

${article(c)}`,
  },

  video_script: {
    tier: "fast",
    schema: z.object({
      title: s.describe("YouTube / Reel title"),
      hook: s.describe("First 3 seconds — what is said and shown"),
      scenes: z.array(z.object({ seconds: s.describe("e.g. 0-5"), visual: s, on_screen_text: s, voice_over: s })),
      call_to_action: s,
      description: s.describe("Video description with the source line and 'Read the full story on SLASH'"),
      hashtags: z.array(s),
      thumbnail_text: s.describe("3 to 5 words"),
      visuals_needed: z.array(s).describe("Shots, photos or graphics the video team must arrange"),
    }),
    prompt: (c) => `TASK: Write a ${c.input.format === "youtube_3min" ? "3-minute YouTube explainer" : "60-second vertical Reel / Short"} script in the story's edition (${lang(c)}).
Only use facts from the story. Respect the identity-protection rules for visuals too (no faces of minors or survivors).

${article(c)}`,
  },

  voice_bulletin: {
    tier: "fast",
    schema: z.object({
      script: s.describe("What the presenter reads aloud: greeting, story, sign-off. Short spoken sentences, numbers written as spoken"),
      duration_seconds: z.number(),
      pronunciation_notes: z.array(s).describe("How to say difficult names or places"),
      whatsapp_caption: s,
    }),
    prompt: (c) => `TASK: Write a spoken news bulletin (about 60–90 seconds) in ${lang(c)} for audio / WhatsApp voice notes.
Start with "SLASH ${c.languageName(c.input.language || c.article?.language_code || "hi")} — " style greeting in that language, end with the sign-off "भाषाएँ अनेक, आवाज़ एक" (or the same idea in that language).

${article(c)}`,
  },

  // ===================== Editor Agent =====================
  fact_check: {
    tier: "smart",
    maxOutputTokens: 5000,
    schema: z.object({
      risk_level: z.enum(["low", "medium", "high"]),
      recommendation: z.enum(["approve", "approve_after_fixes", "request_changes", "hold_for_legal"]),
      claims: z.array(z.object({
        claim: s,
        status: z.enum(["attributed", "needs_source", "doubtful", "opinion_as_fact", "number_check"]),
        suggestion: s,
      })).describe("Every factual claim, number and quote in the story"),
      legal_flags: z.array(z.object({
        text: s.describe("The exact words in the story"),
        issue: z.enum(["defamation", "survivor_or_minor_identity", "communal", "contempt_of_court", "privacy", "election_code", "other"]),
        fix: s,
      })),
      balance: s.describe("Is the other side's version included? Who should be asked?"),
      note_to_reporter: s.describe("Polite, specific note the editor can send, in the story's language"),
    }),
    prompt: (c) => `TASK: Act as the fact-checking and standards desk. Check this story before publication.
You cannot browse the internet: judge only whether each claim is properly attributed and plausible, and point out
what must be verified. Be strict on legal risk (Indian law: defamation, BNS 72 / POCSO identity protection,
contempt of court, Model Code of Conduct during elections, IT Rules 2021).

${article(c)}`,
  },

  copy_edit: {
    tier: "smart",
    maxOutputTokens: 5000,
    schema: z.object({
      edits: z.array(z.object({ original: s, suggestion: s, reason: s })).describe("Up to 30 edits, in order of appearance"),
      structure_advice: z.array(s).describe("Lead, paragraph order, missing subheads, length"),
      readability: z.enum(["easy", "medium", "hard"]),
      style_score: z.number().describe("0 to 10"),
    }),
    prompt: (c) => `TASK: Copy-edit this ${lang(c)} story: spelling (including matras and nuqta), grammar, punctuation,
consistent spellings of names, clarity, repetition and SLASH house style. Do not change facts or meaning.
Quote the original text exactly so the editor can find it.

${article(c)}`,
  },

  // ===================== Growth Agent =====================
  social_pack: {
    tier: "fast",
    schema: z.object({
      facebook: s, x_post: s.describe("Max 260 characters incl. hashtags"), instagram_caption: s,
      whatsapp_channel: s.describe("Short, with emoji where natural, ends with 'पूरी खबर:' and a {link} placeholder"),
      push_notification: z.object({ title: s.describe("Max 50 characters"), body: s.describe("Max 110 characters") }),
      hashtags: z.array(s),
      best_time_to_post: s.describe("A general suggestion, e.g. morning 7–9 for local news"),
    }),
    prompt: (c) => `TASK: Write social media and WhatsApp distribution text for this story in its edition (${lang(c)}).
Accurate, no clickbait, no claims beyond the story. Use {link} where the story link goes. Sponsored stories must say "Sponsored".

${article(c)}`,
  },

  performance_report: {
    tier: "fast",
    schema: z.object({
      headline_summary: s.describe("Three sentences for the editor-in-chief"),
      what_worked: z.array(s),
      under_covered: z.array(s).describe("Districts, editions or beats with few stories or readers"),
      recommendations: z.array(z.object({ action: s, owner: s.describe("Role, e.g. District Bureau Chief, SEO Editor"), expected_impact: s })),
      ad_opportunities: z.array(z.object({ placement: s, audience: s, pitch: s })).describe("Where local ads will sell, based on traffic"),
    }),
    prompt: () => "", // built in context.ts with the analytics numbers
  },

  ad_copy: {
    tier: "fast",
    schema: z.object({
      sponsored_post: z.object({ headline: s, body: s.describe("80–150 words, clearly promotional, starts with 'Sponsored'") }),
      banner_lines: z.array(s).describe("5 short lines for 728x90 / 300x250 banners"),
      whatsapp_pitch: s.describe("Message our sales team sends to the business owner offering SLASH ad packages"),
      compliance_notes: z.array(s).describe("Claims the advertiser must prove (e.g. 'lowest price'), ASCI points"),
    }),
    prompt: (c) => `TASK: Write advertising copy in ${lang(c)} for a local advertiser on SLASH.
Business: ${c.input.business}
Offer / message: ${c.input.offer}
It must be clearly marked "Sponsored" / "प्रायोजित" and must not look like news. Follow ASCI guidelines; no unprovable claims.`,
  },
};

export const performancePrompt = (days: string, data: unknown) => `TASK: Readership & advertising report for the last ${days} days.
Use ONLY these numbers from our analytics (views are one per reader session). Say plainly when data is too thin to conclude.

${JSON.stringify(data, null, 1).slice(0, 20000)}`;
