import Link from "next/link";
import { AgentPanel } from "@/components/newsroom/AgentPanel";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { AGENTS, TASKS, tasksFor } from "@/lib/ai/catalog";
import { isAiConfigured, MODELS } from "@/lib/ai/models";
import { nowMs } from "@/lib/time";

// Agent tasks run as Server Actions on this page; long stories can take up to a minute or two.
export const maxDuration = 120;

const ist = (d: string) => new Date(d).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" });

export default async function AiDesk() {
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
