import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { generateText, Output } from "ai";
import { z } from "zod";
import { SUPABASE_KEY, SUPABASE_URL, isSupabaseConfigured } from "@/lib/env";
import { DEFAULT_LANGUAGES } from "@/lib/i18n";
import { slugify } from "@/lib/slug";
import { HOUSE_RULES, TASK_DEFS } from "./agents";
import { isAiConfigured, modelFor } from "./models";

// =============================================================================================
// News Outsource Agent — the "master AI desk"
// collect feeds (any language) → pick events → read sources → write in SLASH style →
// independent verification → publish (only if every gate passes and mode = auto) or send to
// the review queue → linked editions in every configured language.
// Runs as the bot account (role ai_desk); the database guard enforces mode and daily cap again.
// =============================================================================================

export type OutsourceConfig = {
  mode: "off" | "review" | "auto";
  primary_language: string;
  languages: string[];
  stories_per_run: number;
  daily_publish_cap: number;
  min_independent_sources: number;
  topics: string[];
  feeds: string[];
  never_auto_publish: string[];
};

export const DEFAULT_CONFIG: OutsourceConfig = {
  mode: "review", primary_language: "hi", languages: ["hi", "en"], stories_per_run: 3, daily_publish_cap: 20,
  min_independent_sources: 2, topics: ["Bihar", "India", "World"], feeds: [], never_auto_publish: [],
};

export const isBotConfigured = Boolean(process.env.AI_DESK_EMAIL && process.env.AI_DESK_PASSWORD);

type Item = { url: string; title: string; source: string; domain: string; feed: string; language: string; published: string | null; description: string };
type Source = { name: string; domain: string; url: string; title: string; text: string };
export type StoryOutcome = { title: string; status: "published" | "review" | "rejected" | "failed"; reason: string; articleId?: string; editions?: string[] };
export type OutsourceSummary = {
  ok: boolean; message?: string; mode?: string; feeds: { feed: string; items: number }[]; newItems: number;
  stories: StoryOutcome[]; tokens: number; seconds: number;
};

// Government, courts and UN bodies: one of these counts as two independent sources.
const OFFICIAL = /(\.gov\.in|\.nic\.in|pib\.gov\.in|\.gov$|\.gov\.uk|un\.org|who\.int|worldbank\.org|imf\.org|rbi\.org\.in|sebi\.gov\.in|eci\.gov\.in|sci\.gov\.in|isro\.gov\.in)$/;

// ---------------------------------------------------------------------------------------------
// Bot session
// ---------------------------------------------------------------------------------------------
async function botClient(): Promise<{ db: SupabaseClient; uid: string } | { error: string }> {
  if (!isSupabaseConfigured) return { error: "Supabase is not configured." };
  if (!isBotConfigured) return { error: "Bot account not set: add AI_DESK_EMAIL and AI_DESK_PASSWORD (docs/AI-AGENTS.md)." };
  const db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.auth.signInWithPassword({ email: process.env.AI_DESK_EMAIL!, password: process.env.AI_DESK_PASSWORD! });
  if (error || !data.user) return { error: `Bot sign-in failed: ${error?.message ?? "no user"}` };
  const { data: p } = await db.from("profiles").select("role,is_active").eq("id", data.user.id).maybeSingle();
  if (p?.role !== "ai_desk" || !p.is_active) return { error: "The bot account must be active and have the role “AI News Desk (bot)”." };
  return { db, uid: data.user.id };
}

export async function loadConfig(db: SupabaseClient): Promise<OutsourceConfig> {
  const { data } = await db.from("site_settings").select("value").eq("key", "ai_outsource").maybeSingle();
  return { ...DEFAULT_CONFIG, ...((data?.value as Partial<OutsourceConfig>) ?? {}) };
}

// ---------------------------------------------------------------------------------------------
// Feeds and pages
// ---------------------------------------------------------------------------------------------
const decode = (t: string) => t.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/<[^>]+>/g, " ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;|&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/\s+/g, " ").trim();
const tag = (xml: string, name: string) => decode(xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"))?.[1] ?? "");
const domainOf = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return ""; } };
const UA = { "user-agent": "Mozilla/5.0 (compatible; SLASH-NewsDesk/1.0; +https://slash.news)" };

async function readFeed(feed: string): Promise<Item[]> {
  try {
    const res = await fetch(feed, { headers: UA, signal: AbortSignal.timeout(9000), cache: "no-store" });
    if (!res.ok) return [];
    const xml = await res.text();
    const channel = tag(xml.split(/<item|<entry/i)[0] ?? "", "title");
    const lang = tag(xml.split(/<item|<entry/i)[0] ?? "", "language").slice(0, 10);
    const blocks = [...xml.matchAll(/<item[\s>]([\s\S]*?)<\/item>|<entry[\s>]([\s\S]*?)<\/entry>/gi)].slice(0, 40);
    const dayAgo = Date.now() - 36 * 3600e3;
    return blocks.map((m) => {
      const it = m[1] ?? m[2] ?? "";
      const link = tag(it, "link") || it.match(/<link[^>]*href="([^"]+)"/i)?.[1] || "";
      const google = feed.includes("news.google.com");
      const source = google ? tag(it, "source") : channel || domainOf(link);
      const pub = tag(it, "pubDate") || tag(it, "published") || tag(it, "updated") || tag(it, "dc:date");
      return {
        url: link.trim(), title: tag(it, "title").slice(0, 500), source: source.slice(0, 200),
        domain: google ? (it.match(/<source[^>]*url="([^"]+)"/i)?.[1] ? domainOf(it.match(/<source[^>]*url="([^"]+)"/i)![1]) : source) : domainOf(link),
        feed, language: lang, published: pub && !Number.isNaN(Date.parse(pub)) ? new Date(pub).toISOString() : null,
        description: (tag(it, "description") || tag(it, "summary")).slice(0, 600),
      };
    }).filter((i) => /^https?:\/\//.test(i.url) && i.title && (!i.published || Date.parse(i.published) > dayAgo));
  } catch {
    return [];
  }
}

const googleFeed = (topic: string, hl: "hi" | "en") =>
  `https://news.google.com/rss/search?q=${encodeURIComponent(`${topic} when:1d`)}&${hl === "hi" ? "hl=hi&gl=IN&ceid=IN:hi" : "hl=en-IN&gl=IN&ceid=IN:en"}`;

/** Readable paragraphs of a news page (no images, no scripts). Empty when the site blocks us. */
async function readPage(url: string): Promise<string> {
  if (url.includes("news.google.com")) return "";
  try {
    const res = await fetch(url, { headers: UA, signal: AbortSignal.timeout(9000), cache: "no-store", redirect: "follow" });
    if (!res.ok || !(res.headers.get("content-type") ?? "").includes("html")) return "";
    const html = (await res.text()).replace(/<(script|style|noscript|svg|nav|footer|header|aside|form)[\s\S]*?<\/\1>/gi, " ");
    const body = html.match(/<article[\s\S]*?<\/article>/i)?.[0] ?? html;
    const paras = [...body.matchAll(/<p[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => decode(m[1])).filter((p) => p.length > 60);
    return paras.join("\n").slice(0, 6000);
  } catch {
    return "";
  }
}

// ---------------------------------------------------------------------------------------------
// Model steps
// ---------------------------------------------------------------------------------------------
const s = z.string();
const PickSchema = z.object({
  events: z.array(z.object({
    item_ids: z.array(z.number()).describe("Ids of ALL items about this same event, from any source or language"),
    working_title: s,
    category: z.enum(["bihar", "india", "world", "politics", "business", "economy", "agriculture", "education", "employment", "health", "technology", "sports", "entertainment", "environment", "culture"]),
    newsworthiness: z.number().describe("1 to 10 for SLASH readers in Bihar"),
    sensitive_topic: s.describe("The matching entry of the never-auto-publish list, or empty string"),
    already_covered: z.boolean().describe("True if one of our recent headlines already covers it"),
  })).describe("Most important first; at most 12"),
});

const WriteSchema = z.object({
  headline: s, subheadline: s, summary: s.describe("2 sentences"),
  body: s.describe("Original Markdown story, 250–600 words, every fact attributed to its source"),
  tags: z.array(s), place: s.describe("Place in India/abroad, or empty"),
  claims: z.array(z.object({ claim: s, supported_by: z.array(s).describe("Source names that state it") })),
  conflicts: z.array(s).describe("Where sources disagree; empty if none"),
  confidence: z.number().describe("0 to 1: how well the sources support the whole story"),
});

const VerifySchema = z.object({
  unsupported_claims: z.array(s).describe("Statements in the draft NOT found in any source text"),
  copied_passages: z.array(s).describe("Sentences copied or closely paraphrased (10+ same words in a row) from a source"),
  legal_flags: z.array(z.object({ text: s, issue: z.enum(["defamation", "survivor_or_minor_identity", "communal", "contempt_of_court", "privacy", "election_code", "other"]) })),
  sensitive_topic: s.describe("Matching entry of the never-auto-publish list, or empty"),
  is_opinion_or_rumour: z.boolean().describe("True if the sources themselves only report rumours, claims on social media or opinion"),
  risk_level: z.enum(["low", "medium", "high"]),
  verdict: z.enum(["publish", "review", "reject"]),
  reason: s.describe("One or two sentences, in English, for the editors"),
});

async function ask<T>(tier: "smart" | "fast", schema: z.ZodType<T>, prompt: string, maxOutputTokens: number, system = HOUSE_RULES) {
  const { model, providerOptions } = modelFor(tier);
  const r = await generateText({
    model, providerOptions, system, prompt, output: Output.object({ schema }), maxOutputTokens, maxRetries: 1,
    abortSignal: AbortSignal.timeout(100_000),
  });
  return { out: r.output as T, tokens: (r.usage.inputTokens ?? 0) + (r.usage.outputTokens ?? 0), model };
}

const OUTSOURCE_RULES = `${HOUSE_RULES}

Extra rules for the SLASH AI News Desk (stories built from other publications):
A. Write an ORIGINAL story in your own words. Never copy a sentence; never reuse 10 or more words in a row from a source.
B. Attribute every fact to the publication or official body it came from ("BBC के अनुसार", "PIB ने बताया").
C. Use only facts that appear in the SOURCE TEXTS below. If sources disagree, say so and give both versions.
D. No images, no embeds, no quotes longer than one sentence, and quotes only as the source reported them, attributed.
E. If the sources report only claims, rumours or social-media posts, say clearly that they are unverified.
F. End the body with a line "स्रोत / Sources:" listing the publications used.`;

const languageName = (code: string) => DEFAULT_LANGUAGES.find((l) => l.code === code)?.name ?? code;
const independent = (sources: { domain: string }[]) => {
  const domains = new Set(sources.map((x) => x.domain.split(".").slice(-2).join(".")).filter(Boolean));
  return domains.size + (sources.some((x) => OFFICIAL.test(x.domain)) ? 1 : 0);
};

// ---------------------------------------------------------------------------------------------
// The run
// ---------------------------------------------------------------------------------------------
// One run at a time per server process (Hostinger runs one Node process; the schedule may overlap a manual run).
let running: Promise<OutsourceSummary> | null = null;
export const isOutsourceRunning = () => running !== null;

/** Start a run unless one is already going. Resolves when the run ends. */
export function startOutsource(opts: { budgetMs?: number; force?: boolean } = {}) {
  if (running) return { started: false as const, run: running };
  running = runOutsource(opts).catch((e) => ({ ok: false, message: e instanceof Error ? e.message : String(e), feeds: [], newItems: 0, stories: [], tokens: 0, seconds: 0 }))
    .finally(() => { running = null; });
  return { started: true as const, run: running };
}

async function runOutsource(opts: { budgetMs?: number; force?: boolean } = {}): Promise<OutsourceSummary> {
  const started = Date.now();
  const budget = opts.budgetMs ?? 230_000;
  const summary: OutsourceSummary = { ok: false, feeds: [], newItems: 0, stories: [], tokens: 0, seconds: 0 };
  const done = (message?: string, ok = true) => ({ ...summary, ok, message, seconds: Math.round((Date.now() - started) / 1000) });
  if (!isAiConfigured) return done("AI is not connected (AI Gateway).", false);

  const bot = await botClient();
  if ("error" in bot) return done(bot.error, false);
  const { db, uid } = bot;
  const finish = async (message?: string, ok = true) => {
    const r = done(message, ok);
    await db.from("ai_runs").insert({
      user_id: uid, agent: "outsource", task: "outsource_run", model: modelFor("smart").model, status: ok ? "ok" : "error",
      error: ok ? null : (message ?? "").slice(0, 1000),
      input_preview: `${summary.newItems} new items · ${summary.stories.length} stories${message ? ` · ${message}` : ""}`.slice(0, 500), input: { mode: summary.mode },
      output: { message: message ?? null, stories: summary.stories, feeds: summary.feeds }, output_tokens: summary.tokens, duration_ms: Date.now() - started,
    });
    await db.auth.signOut();
    return r;
  };
  try {
    const cfg = await loadConfig(db);
    summary.mode = cfg.mode;
    if (cfg.mode === "off" && !opts.force) return finish("The News Outsource Agent is switched off.");

    // 1. Collect
    const feedUrls = [...new Set([...cfg.feeds, ...cfg.topics.flatMap((t) => [googleFeed(t, "hi"), googleFeed(t, "en")])])].slice(0, 30);
    const lists = await Promise.all(feedUrls.map(readFeed));
    summary.feeds = feedUrls.map((feed, i) => ({ feed, items: lists[i].length }));
    const byUrl = new Map<string, Item>();
    lists.flat().forEach((i) => { if (!byUrl.has(i.url)) byUrl.set(i.url, i); });
    const items = [...byUrl.values()].slice(0, 400);
    if (!items.length) return finish("No feed returned any item.", false);

    // 2. What have we seen before?
    const seen = new Map<string, string>();
    for (let i = 0; i < items.length; i += 100) {
      const { data } = await db.from("outsource_items").select("url,status").in("url", items.slice(i, i + 100).map((x) => x.url));
      (data ?? []).forEach((r) => seen.set(r.url, r.status));
    }
    const fresh = items.filter((i) => !seen.has(i.url));
    summary.newItems = fresh.length;
    if (fresh.length) {
      await db.from("outsource_items").upsert(fresh.map((i) => ({
        url: i.url.slice(0, 2000), title: i.title, source_name: i.source, source_domain: i.domain, feed: i.feed.slice(0, 2000),
        language: i.language || null, published_at: i.published,
      })), { onConflict: "url", ignoreDuplicates: true });
    }
    if (!fresh.length) return finish("Nothing new in the feeds.");

    // 3. Pick events (candidates: everything not already used; corroboration from all of them)
    const usable = items.filter((i) => !["picked", "published", "review", "rejected"].includes(seen.get(i.url) ?? ""));
    const candidates = usable.slice(0, 160);
    const { data: ours } = await db.from("articles").select("headline,language_code").gte("updated_at", new Date(Date.now() - 48 * 3600e3).toISOString())
      .in("status", ["published", "scheduled", "submitted", "in_review", "approved"]).order("updated_at", { ascending: false }).limit(120);
    const pick = await ask("fast", PickSchema, `TASK: You are the night editor of the SLASH AI News Desk. From these feed items (any language),
  group the items about the same event and choose the events most worth a story for readers in Bihar: Bihar first, then
  India, then world news with an impact on India. Skip celebrity gossip, astrology, listicles, promotions and anything already
  in OUR RECENT HEADLINES. Never-auto-publish list: ${cfg.never_auto_publish.join("; ") || "none"}.

  FEED ITEMS (id · source · title):
  ${candidates.map((c, i) => `${i} · ${c.source} (${c.domain}) · ${c.title}`).join("\n")}

  OUR RECENT HEADLINES:
  ${(ours ?? []).map((o) => `- [${o.language_code}] ${o.headline}`).join("\n") || "(none)"}`, 3000);
    summary.tokens += pick.tokens;

    const events = pick.out.events
      .filter((e) => !e.already_covered && e.newsworthiness >= 6 && e.item_ids.some((id) => candidates[id] && fresh.includes(candidates[id])))
      .slice(0, Math.max(1, Math.min(cfg.stories_per_run, 6)));
    if (!events.length) return finish("No new event was important enough.");

    const { data: cats } = await db.from("categories").select("id,slug");
    const langs = [cfg.primary_language, ...cfg.languages.filter((l) => l !== cfg.primary_language)].filter((l) => DEFAULT_LANGUAGES.some((d) => d.code === l));

    for (const ev of events) {
      if (Date.now() - started > budget - 70_000) break; // leave time to finish cleanly
      const evItems = ev.item_ids.map((id) => candidates[id]).filter(Boolean);
      const urls = evItems.map((i) => i.url);
      await db.from("outsource_items").update({ status: "picked" }).in("url", urls);
      const mark = (status: string, note: string, articleId?: string) =>
        db.from("outsource_items").update({ status, note: note.slice(0, 1000), article_id: articleId ?? null }).in("url", urls);

      try {
        // 4. Read the sources (up to 4 different domains)
        const chosen: Item[] = [];
        for (const i of evItems) if (!chosen.some((c) => c.domain === i.domain) && chosen.length < 4) chosen.push(i);
        const texts = await Promise.all(chosen.map((i) => readPage(i.url)));
        const sources: Source[] = chosen.map((i, k) => ({ name: i.source || i.domain, domain: i.domain, url: i.url, title: i.title, text: texts[k] || i.description }));
        const readable = sources.filter((x) => x.text.length > 200);
        const sourceBlock = sources.map((x, k) => `SOURCE ${k + 1}: ${x.name} (${x.domain}) — ${x.title}\n${x.url}\n"""\n${x.text || "(only the headline is available)"}\n"""`).join("\n\n");
        if (!readable.length) {
          await mark("rejected", "No source text could be read");
          summary.stories.push({ title: ev.working_title, status: "rejected", reason: "No source page could be read; not enough to write a verified story." });
          continue;
        }

        // 5. Write in SLASH style (primary edition)
        const write = await ask("smart", WriteSchema, `TASK: Write a SLASH ${ev.category} story in ${languageName(langs[0])} (${langs[0]}) about: ${ev.working_title}.

  ${sourceBlock}`, 5000, OUTSOURCE_RULES);
        summary.tokens += write.tokens;
        const w = write.out;

        // 6. Independent verification (fresh call; the checker did not write the story)
        const check = await ask("smart", VerifySchema, `TASK: You are the standards editor. Compare the DRAFT with the SOURCE TEXTS sentence by sentence.
  List every statement in the draft that no source supports, every copied passage, every legal risk.
  Never-auto-publish list: ${cfg.never_auto_publish.join("; ") || "none"}.
  verdict "publish" only if: nothing unsupported, nothing copied, no legal flags, not sensitive, risk low.
  verdict "reject" if the event is a rumour, promotional, or the sources are too thin.

  ${sourceBlock}

  DRAFT:
  Headline: ${w.headline}
  Subheadline: ${w.subheadline}
  ${w.body}`, 2500);
        summary.tokens += check.tokens;
        const v = check.out;

        // 7. Gates
        const indep = independent(readable.length >= 2 ? readable : sources);
        const failed: string[] = [];
        if (cfg.mode !== "auto") failed.push(`mode is ${cfg.mode}`);
        if (v.verdict !== "publish") failed.push(`checker verdict: ${v.verdict}`);
        if (v.risk_level !== "low") failed.push(`risk ${v.risk_level}`);
        if (v.unsupported_claims.length) failed.push(`${v.unsupported_claims.length} unsupported claim(s)`);
        if (v.copied_passages.length) failed.push("copied text");
        if (v.legal_flags.length) failed.push("legal flags");
        if (v.is_opinion_or_rumour) failed.push("rumour / opinion");
        if (v.sensitive_topic || ev.sensitive_topic) failed.push(`sensitive topic: ${v.sensitive_topic || ev.sensitive_topic}`);
        if (indep < cfg.min_independent_sources) failed.push(`only ${indep} independent source(s)`);
        if (w.confidence < 0.7) failed.push(`confidence ${w.confidence}`);
        if (v.verdict === "reject") {
          await mark("rejected", v.reason);
          summary.stories.push({ title: w.headline, status: "rejected", reason: v.reason });
          continue;
        }
        let status: "published" | "submitted" = failed.length ? "submitted" : "published";

        const verification = {
          agent: "news_outsource", models: [write.model, check.model], checked_at: new Date().toISOString(),
          sources: sources.map(({ name, domain, url, title }) => ({ name, domain, url, title, read: readable.some((r) => r.url === url) })),
          independent_sources: indep, confidence: w.confidence, claims: w.claims, conflicts: w.conflicts,
          checker: v, gates_failed: failed,
        };
        const base = {
          article_type: "news", byline: "SLASH AI Desk", category_id: cats?.find((c) => c.slug === ev.category)?.id ?? null,
          source_attribution: `${sources.map((x) => x.name).join(", ")} — AI-assisted, cross-checked by SLASH AI Desk`.slice(0, 500),
          ai_verification: verification, is_ai_generated: true,
        };

        // 8. Save the primary edition (fall back to review if the database refuses to publish)
        const insert = async (row: Record<string, unknown>, st: string) =>
          db.from("articles").insert({ ...base, ...row, status: st }).select("id,translation_group").single();
        const primary = {
          language_code: langs[0], slug: `${slugify(w.headline).slice(0, 90)}-${Math.random().toString(36).slice(2, 6)}`,
          headline: w.headline.slice(0, 300), subheadline: w.subheadline.slice(0, 500) || null, summary: w.summary.slice(0, 1000) || null,
          body: w.body.slice(0, 200000), tags: w.tags.slice(0, 10).map((t) => t.slice(0, 60)),
        };
        let res = await insert(primary, status);
        if (res.error && status === "published") { failed.push(`database: ${res.error.message}`); status = "submitted"; res = await insert(primary, status); }
        if (res.error || !res.data) throw new Error(res.error?.message ?? "insert failed");
        const art = res.data;
        await db.from("article_sources").insert(sources.map((x) => ({ article_id: art.id, name: x.name.slice(0, 200), source_type: OFFICIAL.test(x.domain) ? "official" : "media", url: x.url, description: x.title.slice(0, 1000) })));
        await db.from("editorial_comments").insert({ article_id: art.id, body: [
          `SLASH AI Desk — ${status === "published" ? "auto-published" : "sent for human review"}`,
          failed.length ? `Why not auto-published: ${failed.join("; ")}` : "All safety gates passed.",
          `Checker: ${v.reason}`,
          ...v.unsupported_claims.map((c) => `☐ Unsupported: ${c}`),
          ...v.legal_flags.map((f) => `⚠ ${f.issue}: ${f.text}`),
          ...w.conflicts.map((c) => `↔ Sources disagree: ${c}`),
        ].join("\n").slice(0, 4000) });

        // 9. Other editions
        const editions = [langs[0]];
        for (const lang of langs.slice(1)) {
          if (Date.now() - started > budget - 35_000) break;
          try {
            const ctx = { input: { language: lang }, languageName, article: { ...primary, article_type: "news", byline: "SLASH AI Desk", source_attribution: base.source_attribution, category: ev.category, place: w.place, sources: [], subheadline: primary.subheadline, summary: primary.summary } };
            const tr = await ask("smart", TASK_DEFS.translate.schema as z.ZodType<{ headline: string; subheadline: string; summary: string; body: string; tags: string[] }>,
              TASK_DEFS.translate.prompt(ctx), 6000, OUTSOURCE_RULES);
            summary.tokens += tr.tokens;
            const row = {
              translation_group: art.translation_group, language_code: lang, slug: `${primary.slug}-${lang}`.slice(0, 200),
              headline: tr.out.headline.slice(0, 300), subheadline: tr.out.subheadline.slice(0, 500) || null, summary: tr.out.summary.slice(0, 1000) || null,
              body: tr.out.body.slice(0, 200000), tags: tr.out.tags.slice(0, 10).map((t) => t.slice(0, 60)),
            };
            let t = await insert(row, status);
            if (t.error && status === "published") t = await insert(row, "submitted");
            if (!t.error) editions.push(lang);
          } catch { /* one failed edition must not stop the others */ }
        }

        await mark(status === "published" ? "published" : "review", failed.join("; ") || "published", art.id);
        summary.stories.push({ title: w.headline, status: status === "published" ? "published" : "review", reason: failed.join("; ") || "All gates passed", articleId: art.id, editions });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await mark("failed", msg);
        summary.stories.push({ title: ev.working_title, status: "failed", reason: msg.slice(0, 200) });
      }
    }

    return finish();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    const hint = /credit card|402|403|insufficient|quota|budget/i.test(msg) ? " — check AI Gateway: credit card, credits and the key's budget" : "";
    return finish(`Stopped: ${msg.slice(0, 300)}${hint}`, false);
  }
}
