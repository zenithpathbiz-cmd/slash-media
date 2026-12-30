"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireNewsroom } from "@/lib/auth";
import { DEFAULT_LANGUAGES } from "@/lib/i18n";
import { after } from "next/server";
import { DEFAULT_CONFIG, loadConfig, startOutsource, type OutsourceConfig } from "@/lib/ai/outsource";

const LANGS = DEFAULT_LANGUAGES.map((l) => l.code);
const lines = (v: FormDataEntryValue | null, max: number, len: number) =>
  String(v ?? "").split(/\r?\n|,/).map((x) => x.trim()).filter(Boolean).slice(0, max).map((x) => x.slice(0, len));
const int = (v: FormDataEntryValue | null, min: number, max: number, dflt: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : dflt;
};

export async function saveOutsourceConfig(form: FormData) {
  const { db } = await requireNewsroom("settings.manage");
  const current = await loadConfig(db);
  const mode = String(form.get("mode"));
  const languages = form.getAll("languages").map(String).filter((l) => LANGS.includes(l));
  const primary = String(form.get("primary_language"));
  const cfg: OutsourceConfig = {
    ...current,
    mode: mode === "auto" || mode === "review" ? mode : "off",
    primary_language: LANGS.includes(primary) ? primary : DEFAULT_CONFIG.primary_language,
    languages: [...new Set([LANGS.includes(primary) ? primary : "hi", ...languages])],
    stories_per_run: int(form.get("stories_per_run"), 1, 6, 3),
    daily_publish_cap: int(form.get("daily_publish_cap"), 0, 200, 20),
    min_independent_sources: int(form.get("min_independent_sources"), 1, 4, 2),
    topics: lines(form.get("topics"), 10, 80),
    feeds: lines(form.get("feeds"), 25, 500).filter((u) => /^https:\/\//.test(u)),
    never_auto_publish: lines(form.get("never_auto_publish"), 30, 120),
  };
  if (cfg.mode === "auto" && form.get("confirm_auto") !== "on") redirect("/newsroom/ai?outsource_error=Tick+the+confirmation+to+switch+on+auto-publish#outsource");
  const { error } = await db.from("site_settings").upsert({ key: "ai_outsource", value: cfg, updated_at: new Date().toISOString() });
  revalidatePath("/newsroom/ai");
  redirect(`/newsroom/ai?${error ? `outsource_error=${encodeURIComponent(error.message)}` : "outsource_saved=1"}#outsource`);
}

/** Start a desk run now (same pipeline as the schedule, as the bot account). It continues in the background. */
export async function runOutsourceNow(): Promise<{ ok: boolean; message: string }> {
  const { permissions } = await requireNewsroom("ai.manage");
  if (!permissions.has("ai.outsource")) return { ok: false, message: "Your role needs “Run the News Outsource Agent”." };
  const { started, run } = startOutsource({ budgetMs: 270_000, force: true });
  after(() => run);
  return started
    ? { ok: true, message: "The desk has started. It takes 2–4 minutes; refresh this page to see the result under Recent desk runs." }
    : { ok: true, message: "A desk run is already in progress. Refresh in a few minutes." };
}
