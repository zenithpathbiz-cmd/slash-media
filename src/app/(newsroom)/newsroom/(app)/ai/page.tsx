import Link from "next/link";
import { AgentPanel } from "@/components/newsroom/AgentPanel";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { AGENTS, TASKS, tasksFor } from "@/lib/ai/catalog";
import { isAiConfigured, MODELS } from "@/lib/ai/models";
import { nowMs } from "@/lib/time";
import { DEFAULT_LANGUAGES } from "@/lib/i18n";
import { isBotConfigured, isOutsourceRunning, loadConfig } from "@/lib/ai/outsource";
import { OutsourceRunButton } from "@/components/newsroom/OutsourceRunButton";
import { saveOutsourceConfig } from "./outsource-actions";

// Agent tasks run as Server Actions on this page; a News Desk run can take a few minutes.
export const maxDuration = 300;

const ist = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

type OutsourceRun = { id: string; created_at: string; status: string; output: { message?: string | null; stories?: { title: string; status: string; reason: string; articleId?: string }[] } | null };

export default async function AiDesk({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const { db, uid, permissions, profile } = await requireNewsroom("ai.use");
  const manage = permissions.has("ai.manage");
  const since = new Date(nowMs() - 30 * 864e5).toISOString();
  const [{ data: langs }, { data: quota }, { data: runs }, { data: usage }] = await Promise.all([
    db.from("languages").select("code,name,native_name").eq("is_active", true).order("sort_order"),
    db.rpc("ai_quota").maybeSingle<{ used_hour: number; per_hour: number; used_day: number; per_day: number }>(),
    db.from("ai_runs").select("id,agent,task,status,error,article_id,input_preview,input_tokens,output_tokens,applied_at,created_at,user_id,user:profiles(display_name,full_name)")
      .order("created_at", { ascending: false }).limit(manage ? 50 : 20),
    manage ? db.from("ai_runs").select("agent,input_tokens,output_tokens,status").gte("created_at", since).limit(20000) : Promise.resolve({ data: null }),
  ]);
  const desk = manage || permissions.has("ai.outsource");
  const [cfg, { data: deskRuns }] = desk
    ? await Promise.all([loadConfig(db), db.from("ai_runs").select("id,created_at,status,output").eq("agent", "outsource").order("created_at", { ascending: false }).limit(8)])
    : [null, { data: null }];
  const canSettings = permissions.has("settings.manage");
  const languages = (langs ?? []).map((l) => ({ value: l.code, label: `${l.native_name} · ${l.name}` }));
  const defaultLanguage = profile.languages[0] ?? "hi";
  const label = (task: string) => TASKS.find((t) => t.id === task)?.label ?? task;
  const totals = AGENTS.map((a) => {
    const r = (usage ?? []).filter((u) => u.agent === a.id);
    return { ...a, runs: r.length, errors: r.filter((u) => u.status === "error").length, tokens: r.reduce((n, u) => n + u.input_tokens + u.output_tokens, 0) };
  });

  return (
    <>
      <PageTitle action={quota && <span className="text-sm text-gray-600">Your limit: {quota.used_hour}/{quota.per_hour} this hour · {quota.used_day}/{quota.per_day} today</span>}>
        AI Desk
      </PageTitle>
      {!isAiConfigured && (
        <p role="alert" className="mb-4 rounded bg-amber-50 p-3 text-sm text-amber-900">
          AI is not connected in this environment. On Vercel it works through AI Gateway automatically; elsewhere set <code>AI_GATEWAY_API_KEY</code>. See <code>docs/AI-AGENTS.md</code>.
        </p>
      )}
      <div className="mb-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {AGENTS.map((a) => (
          <div key={a.id} className="rounded-lg border-t-4 border-red bg-white p-4 shadow-sm">
            <p className="text-2xl" aria-hidden>{a.icon}</p>
            <p className="font-black">{a.name}</p>
            <p className="text-xs text-gray-500">{a.hindi}</p>
            <p className="mt-2 text-sm text-gray-700">{a.blurb}</p>
            <p className="mt-2 text-xs text-gray-500">{TASKS.filter((t) => t.agent === a.id).map((t) => t.label).join(" · ")}</p>
          </div>
        ))}
      </div>

      <AgentPanel tasks={tasksFor(permissions, "desk")} languages={languages} defaultLanguage={defaultLanguage} />
      <p className="mt-3 text-sm text-gray-600">
        Story tasks — headlines & SEO, translation, video script, voice bulletin, fact-check, copy edit and the social pack — are on each
        story’s page under <b>AI agents for this story</b>. <Link href="/newsroom/articles" className="font-bold text-red underline">Open a story →</Link>
      </p>


      {desk && cfg && (
        <section id="outsource" className="mt-8 rounded-lg border-t-8 border-red bg-white p-5 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-2xl" aria-hidden>📰</p>
              <p className="text-lg font-black">News Outsource Agent — Master AI Desk</p>
              <p className="text-xs text-gray-500">न्यूज़ आउटसोर्स एजेंट</p>
              <p className="mt-1 max-w-3xl text-sm text-gray-700">Picks India and world news from feeds in any language, reads the sources, cross-checks them,
                writes an original SLASH story in every chosen edition, and publishes it itself only when every safety gate passes.
                Everything else goes to the review queue.</p>
            </div>
            <span className={`rounded-full px-3 py-1 text-sm font-black uppercase ${cfg.mode === "auto" ? "bg-red text-white" : cfg.mode === "review" ? "bg-amber-100 text-amber-800" : "bg-gray-200"}`}>
              {cfg.mode === "auto" ? "Auto-publish ON" : cfg.mode === "review" ? "Drafts for review" : "Off"}
            </span>
          </div>
          <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-xs">
            <li>{isAiConfigured ? "✅" : "❌"} AI Gateway</li>
            <li>{isBotConfigured ? "✅" : "❌"} Bot account (AI_DESK_EMAIL / AI_DESK_PASSWORD)</li>
            <li>{process.env.CRON_SECRET ? "✅" : "❌"} Schedule secret (CRON_SECRET)</li>
            {isOutsourceRunning() && <li className="font-bold text-red">● A desk run is in progress</li>}
          </ul>
          {sp.outsource_saved && <p role="status" className="mt-3 rounded bg-green-50 p-2 text-sm text-green-800">Settings saved.</p>}
          {sp.outsource_error && <p role="alert" className="mt-3 rounded bg-red/10 p-2 text-sm text-red">{sp.outsource_error}</p>}

          <div className="mt-4 grid gap-6 lg:grid-cols-2">
            <div>
              <p className="mb-2 text-sm font-black uppercase">Safety gates for auto-publish</p>
              <ul className="list-disc space-y-1 ps-5 text-sm text-gray-700">
                <li>At least {cfg.min_independent_sources} independent sources (a government / UN source counts as two)</li>
                <li>A second AI checker finds no unsupported claim, no copied text, no legal flag, risk “low”</li>
                <li>Not a rumour and not on the never-auto-publish list</li>
                <li>Writer confidence ≥ 0.7; at most {cfg.daily_publish_cap} auto-published stories (incl. editions) per day</li>
                <li>Labelled “AI-assisted” for readers; sources listed; verification report kept on the story</li>
                <li>The database itself refuses bot publishing when the mode is not “auto” or the cap is reached</li>
              </ul>
              {manage && <div className="mt-4"><OutsourceRunButton /></div>}
              <p className="mt-4 mb-2 text-sm font-black uppercase">Recent desk runs</p>
              {(deskRuns ?? []).length === 0 ? <p className="text-sm text-gray-500">No runs yet.</p> : (
                <ul className="space-y-2 text-sm">
                  {((deskRuns ?? []) as OutsourceRun[]).map((r) => (
                    <li key={r.id} className="border-s-2 border-gray-200 ps-3">
                      <span className="text-xs text-gray-500">{ist(r.created_at)}</span>
                      {r.output?.message && <span className={`block ${r.status === "error" ? "text-red" : "text-gray-500"}`}>{r.output.message}</span>}
                      {(r.output?.stories ?? []).length === 0 && !r.output?.message && <span className="block text-gray-500">No story this run</span>}
                      {(r.output?.stories ?? []).map((st, i) => (
                        <span key={i} className="block"><b className="uppercase text-xs">{st.status}</b> · {st.articleId ? <Link href={`/newsroom/articles/${st.articleId}`} className="underline">{st.title}</Link> : st.title}</span>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            {canSettings && (
              <form action={saveOutsourceConfig} className="space-y-3 text-sm">
                <p className="text-sm font-black uppercase">Settings</p>
                <fieldset className="space-y-1">
                  <legend className="font-semibold">Mode</legend>
                  <label className="block"><input type="radio" name="mode" value="off" defaultChecked={cfg.mode === "off"} /> Off</label>
                  <label className="block"><input type="radio" name="mode" value="review" defaultChecked={cfg.mode === "review"} /> Write drafts, editors publish (recommended to start)</label>
                  <label className="block"><input type="radio" name="mode" value="auto" defaultChecked={cfg.mode === "auto"} /> Auto-publish when all gates pass</label>
                  <label className="mt-1 block rounded bg-amber-50 p-2 text-xs text-amber-900"><input type="checkbox" name="confirm_auto" /> I understand SLASH is legally responsible for auto-published stories (IT Rules 2021, defamation) and an editor will check the AI-published list every day.</label>
                </fieldset>
                <label className="block font-semibold">Main edition
                  <select name="primary_language" defaultValue={cfg.primary_language} className="mt-1 block rounded border-2 p-1.5 font-normal">
                    {DEFAULT_LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native_name} · {l.name}</option>)}
                  </select>
                </label>
                <fieldset><legend className="font-semibold">Also write in</legend>
                  <div className="flex flex-wrap gap-x-4">{DEFAULT_LANGUAGES.map((l) => <label key={l.code}><input type="checkbox" name="languages" value={l.code} defaultChecked={cfg.languages.includes(l.code)} /> {l.native_name}</label>)}</div>
                  <p className="text-xs text-gray-500">Each extra edition is one more AI call per story (more cost and time).</p>
                </fieldset>
                <div className="flex flex-wrap gap-3">
                  <label className="font-semibold">Stories per run<input type="number" name="stories_per_run" min={1} max={6} defaultValue={cfg.stories_per_run} className="mt-1 block w-24 rounded border-2 p-1.5" /></label>
                  <label className="font-semibold">Daily publish cap<input type="number" name="daily_publish_cap" min={0} max={200} defaultValue={cfg.daily_publish_cap} className="mt-1 block w-24 rounded border-2 p-1.5" /></label>
                  <label className="font-semibold">Min. sources<input type="number" name="min_independent_sources" min={1} max={4} defaultValue={cfg.min_independent_sources} className="mt-1 block w-24 rounded border-2 p-1.5" /></label>
                </div>
                <label className="block font-semibold">Topics to search (Google News, Hindi + English), comma separated
                  <input name="topics" defaultValue={cfg.topics.join(", ")} className="mt-1 block w-full rounded border-2 p-1.5 font-normal" /></label>
                <label className="block font-semibold">RSS feeds (one per line, any language)
                  <textarea name="feeds" rows={6} defaultValue={cfg.feeds.join("\n")} className="mt-1 block w-full rounded border-2 p-1.5 font-mono text-xs font-normal" /></label>
                <label className="block font-semibold">Never auto-publish (always send to editors), one per line
                  <textarea name="never_auto_publish" rows={5} defaultValue={cfg.never_auto_publish.join("\n")} className="mt-1 block w-full rounded border-2 p-1.5 font-normal" /></label>
                <button className="min-h-10 rounded-full bg-red px-5 font-bold text-white">Save desk settings</button>
              </form>
            )}
          </div>
        </section>
      )}
      {manage && (
        <section className="mt-8 rounded-lg bg-white p-4 shadow-sm">
          <p className="mb-3 font-black uppercase">Usage — last 30 days</p>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-gray-500"><th className="py-1">Agent</th><th>Runs</th><th>Errors</th><th>Tokens</th></tr></thead>
            <tbody>{totals.map((t) => <tr key={t.id} className="border-t"><td className="py-1.5 font-semibold">{t.icon} {t.name}</td><td>{t.runs}</td><td>{t.errors}</td><td>{t.tokens.toLocaleString("en-IN")}</td></tr>)}</tbody>
          </table>
          <p className="mt-2 text-xs text-gray-500">Models: smart = {MODELS.smart}, fast = {MODELS.fast}. Exact cost per request is in Vercel → AI Gateway → Logs. Limits are in site settings key <code>ai_limits</code>.</p>
        </section>
      )}

      <section className="mt-6 rounded-lg bg-white p-4 shadow-sm">
        <p className="mb-3 font-black uppercase">{manage ? "Recent AI runs (all staff)" : "Your recent AI runs"}</p>
        {(runs ?? []).length === 0 ? <p className="text-sm text-gray-500">No runs yet.</p> : (
          <ul className="divide-y text-sm">
            {(runs ?? []).map((r) => {
              const who = (r.user as unknown as { display_name: string | null; full_name: string | null } | null);
              return (
                <li key={r.id} className="flex flex-wrap items-baseline gap-x-3 py-2">
                  <span className="text-xs text-gray-500">{ist(r.created_at)}</span>
                  <span className="font-bold">{label(r.task)}</span>
                  {r.status === "error" ? <span className="rounded bg-red/10 px-1.5 text-xs text-red" title={r.error ?? ""}>error</span> : r.applied_at && <span className="rounded bg-emerald-100 px-1.5 text-xs text-emerald-800">applied</span>}
                  <span className="min-w-0 flex-1 truncate text-gray-600">{r.input_preview}</span>
                  {r.article_id && <Link href={`/newsroom/articles/${r.article_id}`} className="text-xs font-bold text-red underline">story</Link>}
                  {manage && r.user_id !== uid && <span className="text-xs text-gray-500">{who?.display_name || who?.full_name}</span>}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
