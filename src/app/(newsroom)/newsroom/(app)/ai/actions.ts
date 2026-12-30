"use server";
import { revalidatePath } from "next/cache";
import { generateText, Output } from "ai";
import { requireNewsroom } from "@/lib/auth";
import { DEFAULT_LANGUAGES } from "@/lib/i18n";
import { slugify } from "@/lib/slug";
import { taskById, type AgentId } from "@/lib/ai/catalog";
import { HOUSE_RULES, TASK_DEFS, performancePrompt, type TaskContext } from "@/lib/ai/agents";
import { isAiConfigured, modelFor } from "@/lib/ai/models";
import { loadArticle, loadPerformance, loadTrends } from "@/lib/ai/context";

export type RunResult =
  | { ok: true; runId: string | null; output: Record<string, unknown>; model: string; tokens: number; seconds: number }
  | { ok: false; error: string };

const LANGS = new Set(DEFAULT_LANGUAGES.map((l) => l.code));
const languageName = (code: string) => DEFAULT_LANGUAGES.find((l) => l.code === code)?.name ?? code;

/** Run one agent task. Runs with the signed-in user's session, is rate-limited and logged in ai_runs. */
export async function runAgentTask(taskId: string, rawInput: Record<string, string>, articleId?: string): Promise<RunResult> {
  const { db, permissions } = await requireNewsroom();
  const meta = taskById(taskId);
  const def = TASK_DEFS[taskId];
  if (!meta || !def) return { ok: false, error: "Unknown AI task." };
  if (!permissions.has("ai.use")) return { ok: false, error: "Your role cannot use AI agents. Ask an admin to grant “Use AI agents”." };
  if (meta.anyOf && !meta.anyOf.some((p) => permissions.has(p))) return { ok: false, error: "Your role does not have the permission this task needs." };
  if (!isAiConfigured) return { ok: false, error: "AI is not connected yet. Deploy on Vercel (AI Gateway) or set AI_GATEWAY_API_KEY — see docs/AI-AGENTS.md." };

  // Clean the form input: only known fields, trimmed, size-limited.
  const input: Record<string, string> = {};
  for (const f of meta.fields) {
    const v = String(rawInput[f.name] ?? "").trim().slice(0, f.kind === "textarea" ? 16000 : 300);
    if (f.kind === "language" && v && !LANGS.has(v)) return { ok: false, error: "Choose a valid edition." };
    if (f.kind === "select" && v && !f.options.some(([o]) => o === v)) return { ok: false, error: `Choose a valid ${f.label.toLowerCase()}.` };
    if ("required" in f && f.required && v.length < 3) return { ok: false, error: `Fill in “${f.label}”.` };
    input[f.name] = v;
  }

  const { data: quota } = await db.rpc("ai_quota").maybeSingle<{ allowed: boolean; used_hour: number; per_hour: number; used_day: number; per_day: number }>();
  if (quota && !quota.allowed) return { ok: false, error: `AI limit reached (${quota.used_hour}/${quota.per_hour} this hour, ${quota.used_day}/${quota.per_day} today). Try later or ask an admin to raise it.` };

  const ctx: TaskContext = { input, languageName };
  if (meta.scope === "article") {
    if (!articleId) return { ok: false, error: "Open a story to use this task." };
    const article = await loadArticle(db, articleId);
    if (!article) return { ok: false, error: "Story not found or you cannot open it." };
    ctx.article = article;
    if (taskId === "translate") {
      if (!input.language) return { ok: false, error: "Choose the target edition." };
      if (input.language === article.language_code) return { ok: false, error: "The story is already in that edition." };
    }
  }
  let prompt: string;
  if (taskId === "trend_scan") { ctx.data = await loadTrends(db, input.topic); prompt = def.prompt(ctx); }
  else if (taskId === "performance_report") { const days = Number(input.days || 7); prompt = performancePrompt(String(days), await loadPerformance(db, days)); }
  else prompt = def.prompt(ctx);

  const { model, providerOptions } = modelFor(def.tier);
  const started = Date.now();
  const log = {
    agent: meta.agent as AgentId, task: taskId, article_id: articleId ?? null, model,
    language_code: input.language || ctx.article?.language_code || null,
    input_preview: (input.topic || input.notes || input.business || ctx.article?.headline || "").slice(0, 500), input,
  };
  try {
    const result = await generateText({
      model, providerOptions, system: HOUSE_RULES, prompt,
      output: Output.object({ schema: def.schema }),
      maxOutputTokens: def.maxOutputTokens ?? 3000, maxRetries: 1, abortSignal: AbortSignal.timeout(110_000),
    });
    const output = result.output as Record<string, unknown>;
    const tokens = { input_tokens: result.usage.inputTokens ?? 0, output_tokens: result.usage.outputTokens ?? 0 };
    const seconds = Math.round((Date.now() - started) / 100) / 10;
    const { data: run } = await db.from("ai_runs").insert({ ...log, output, ...tokens, duration_ms: Date.now() - started }).select("id").single();
    return { ok: true, runId: run?.id ?? null, output, model, tokens: tokens.input_tokens + tokens.output_tokens, seconds };
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    await db.from("ai_runs").insert({ ...log, status: "error", error: message.slice(0, 1000), duration_ms: Date.now() - started });
    return { ok: false, error: `The AI model could not finish this task (${message.slice(0, 160)}). Try again.` };
  }
}

// ---------------------------------------------------------------------------------------------
// One-click "apply" actions — always create drafts or change metadata only; never publish.
// ---------------------------------------------------------------------------------------------
type Applied = { ok: true; id?: string } | { ok: false; error: string };

async function ownRun(runId: string, task: string) {
  const s = await requireNewsroom();
  const { data } = await s.db.from("ai_runs").select("id,task,article_id,language_code,input,output,status").eq("id", runId).eq("user_id", s.uid).maybeSingle();
  if (!data || data.task !== task || data.status !== "ok") return { s, run: null };
  return { s, run: data as { id: string; article_id: string | null; language_code: string | null; input: Record<string, string>; output: Record<string, unknown> } };
}
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const list = (v: unknown, max = 60) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => x.trim().slice(0, max)).filter(Boolean) : []);
const uniqueSlug = (base: string) => `${slugify(base).slice(0, 100)}-${Math.random().toString(36).slice(2, 6)}`;
const markApplied = (db: Awaited<ReturnType<typeof requireNewsroom>>["db"], id: string) => db.from("ai_runs").update({ applied_at: new Date().toISOString() }).eq("id", id);

export async function applySeo(runId: string, headlineIndex: number | null): Promise<Applied> {
  const { s, run } = await ownRun(runId, "headline_seo");
  if (!run?.article_id) return { ok: false, error: "Run not found." };
  const o = run.output;
  const { data: a } = await s.db.from("articles").select("tags").eq("id", run.article_id).single();
  const patch: Record<string, unknown> = {
    seo_title: str(o.seo_title, 120) || null, seo_description: str(o.seo_description, 320) || null,
    tags: [...new Set([...((a?.tags as string[]) ?? []), ...list(o.tags)])].slice(0, 15),
  };
  const options = Array.isArray(o.headlines) ? (o.headlines as { text?: string }[]) : [];
  if (headlineIndex !== null && options[headlineIndex]?.text) patch.headline = str(options[headlineIndex].text, 300);
  const { error } = await s.db.from("articles").update(patch).eq("id", run.article_id);
  if (error) return { ok: false, error: error.message };
  await markApplied(s.db, run.id);
  revalidatePath(`/newsroom/articles/${run.article_id}`);
  return { ok: true, id: run.article_id };
}

export async function createDraftFromRun(runId: string): Promise<Applied> {
  const { s, run } = await ownRun(runId, "draft_to_article");
  if (!run) return { ok: false, error: "Run not found." };
  if (!s.permissions.has("articles.create")) return { ok: false, error: "Your role cannot create stories." };
  const o = run.output;
  const headline = str(o.headline, 300);
  if (headline.length < 3) return { ok: false, error: "The draft has no headline." };
  const { data, error } = await s.db.from("articles").insert({
    language_code: run.language_code || "hi", slug: uniqueSlug(headline), headline,
    subheadline: str(o.subheadline, 500) || null, summary: str(o.summary, 1000) || null, body: str(o.body, 200000),
    tags: list(o.tags).slice(0, 10), article_type: ["news", "ground_report", "breaking", "explainer", "interview", "opinion"].includes(run.input.article_type) ? run.input.article_type : "news",
  }).select("id").single();
  if (error) return { ok: false, error: error.message };
  const checks = [...list(o.facts_to_verify, 400).map((x) => `☐ Verify: ${x}`), ...list(o.missing_information, 400).map((x) => `☐ Find out: ${x}`)];
  if (checks.length) await s.db.from("editorial_comments").insert({ article_id: data.id, body: `AI draft checklist (Newsroom Agent):\n${checks.join("\n")}`.slice(0, 4000) });
  await markApplied(s.db, run.id);
  return { ok: true, id: data.id };
}

export async function createTranslationFromRun(runId: string): Promise<Applied> {
  const { s, run } = await ownRun(runId, "translate");
  if (!run?.article_id || !run.language_code) return { ok: false, error: "Run not found." };
  const { data: src } = await s.db.from("articles").select("translation_group,slug,category_id,location_id,article_type,cover_image_url,cover_caption,cover_credit,source_attribution,is_sponsored").eq("id", run.article_id).single();
  if (!src) return { ok: false, error: "Source story not found." };
  const o = run.output;
  const { data, error } = await s.db.from("articles").insert({
    translation_group: src.translation_group, language_code: run.language_code, slug: `${src.slug}-${run.language_code}`.slice(0, 200),
    headline: str(o.headline, 300), subheadline: str(o.subheadline, 500) || null, summary: str(o.summary, 1000) || null, body: str(o.body, 200000),
    tags: list(o.tags).slice(0, 10), category_id: src.category_id, location_id: src.location_id, article_type: src.article_type,
    is_sponsored: src.is_sponsored, cover_image_url: src.cover_image_url, cover_caption: src.cover_caption, cover_credit: src.cover_credit,
    source_attribution: src.source_attribution,
  }).select("id").single();
  if (error) return { ok: false, error: /duplicate|unique/i.test(error.message) ? "This edition already exists for the story." : error.message };
  const notes = list(o.translator_notes, 400);
  if (notes.length) await s.db.from("editorial_comments").insert({ article_id: data.id, body: `AI translation notes (Language & Media Agent):\n${notes.map((n) => `• ${n}`).join("\n")}`.slice(0, 4000) });
  await markApplied(s.db, run.id);
  return { ok: true, id: data.id };
}
