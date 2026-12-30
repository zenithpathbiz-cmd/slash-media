"use client";
import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AGENTS, type TaskMeta } from "@/lib/ai/catalog";
import { applySeo, createDraftFromRun, createTranslationFromRun, runAgentTask, type RunResult } from "@/app/(newsroom)/newsroom/(app)/ai/actions";

type Opt = { value: string; label: string };

/** Four AI agents with their tasks: pick a task, fill the form, run, review, apply. */
export function AgentPanel({ tasks, articleId, languages, defaultLanguage, compact }: {
  tasks: TaskMeta[]; articleId?: string; languages: Opt[]; defaultLanguage: string; compact?: boolean;
}) {
  const agents = AGENTS.filter((a) => tasks.some((t) => t.agent === a.id));
  const [agentId, setAgentId] = useState(agents[0]?.id);
  const agentTasks = tasks.filter((t) => t.agent === agentId);
  const [taskId, setTaskId] = useState<string | undefined>(agentTasks[0]?.id);
  const task = tasks.find((t) => t.id === taskId && t.agent === agentId) ?? agentTasks[0];
  const [results, setResults] = useState<Record<string, RunResult>>({});
  const [pending, start] = useTransition();
  if (!agents.length) return null;

  const pickAgent = (id: typeof agentId) => { setAgentId(id); setTaskId(tasks.find((t) => t.agent === id)?.id); };
  const run = (form: FormData) => {
    if (!task) return;
    const input = Object.fromEntries(task.fields.map((f) => [f.name, String(form.get(f.name) ?? "")]));
    start(async () => { const r = await runAgentTask(task.id, input, articleId); setResults((m) => ({ ...m, [task.id]: r })); });
  };
  const result = task ? results[task.id] : undefined;

  return (
    <section className={`rounded-lg bg-white shadow-sm ${compact ? "p-4" : "p-5"}`} aria-label="AI agents">
      <div className="mb-4 flex flex-wrap gap-2" role="tablist">
        {agents.map((a) => (
          <button key={a.id} type="button" role="tab" aria-selected={a.id === agentId} onClick={() => pickAgent(a.id)}
            className={`rounded-full px-4 py-2 text-sm font-bold ${a.id === agentId ? "bg-ink text-white" : "bg-gray-100 hover:bg-gray-200"}`}>
            <span aria-hidden>{a.icon}</span> {a.name}
          </button>
        ))}
      </div>
      {!compact && <p className="mb-3 text-sm text-gray-600">{AGENTS.find((a) => a.id === agentId)?.hindi} — {AGENTS.find((a) => a.id === agentId)?.blurb}</p>}
      <div className="mb-4 flex flex-wrap gap-2">
        {agentTasks.map((t) => (
          <button key={t.id} type="button" onClick={() => setTaskId(t.id)}
            className={`rounded border-2 px-3 py-1.5 text-sm font-semibold ${t.id === task?.id ? "border-red text-red" : "border-gray-200 hover:border-gray-400"}`}>
            {t.label}{results[t.id]?.ok && " ✓"}
          </button>
        ))}
      </div>

      {task && (
        <form action={run} key={task.id} className="space-y-3">
          <p className="text-sm text-gray-600">{task.hint}</p>
          {task.fields.map((f) => (
            <label key={f.name} className="block text-sm font-semibold">
              {f.label}
              {f.kind === "textarea" && <textarea name={f.name} rows={8} required={f.required} placeholder={f.placeholder} className="mt-1 block w-full rounded border-2 p-2 font-normal" />}
              {f.kind === "text" && <input name={f.name} required={f.required} placeholder={f.placeholder} className="mt-1 block w-full rounded border-2 p-2 font-normal" />}
              {f.kind === "language" && (
                <select name={f.name} defaultValue={task.id === "translate" ? languages.find((l) => l.value !== defaultLanguage)?.value : defaultLanguage} className="mt-1 block rounded border-2 p-2 font-normal">
                  {languages.map((l) => <option key={l.value} value={l.value}>{l.label}</option>)}
                </select>
              )}
              {f.kind === "select" && (
                <select name={f.name} className="mt-1 block rounded border-2 p-2 font-normal">
                  {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </select>
              )}
            </label>
          ))}
          <button disabled={pending} className="min-h-10 rounded-full bg-red px-5 text-sm font-bold text-white hover:bg-red-dark disabled:opacity-60">
            {pending ? "Agent is working… (10–60 sec)" : result ? "Run again" : "Run agent"}
          </button>
        </form>
      )}

      {result && !result.ok && <p role="alert" className="mt-4 rounded bg-red/10 p-3 text-sm text-red">{result.error}</p>}
      {result?.ok && task && <Result task={task} r={result} languages={languages} />}
    </section>
  );
}

function Result({ task, r, languages }: { task: TaskMeta; r: Extract<RunResult, { ok: true }>; languages: Opt[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const text = useMemo(() => toText(r.output), [r.output]);
  const after = (res: { ok: true; id?: string } | { ok: false; error: string }, go: boolean) => {
    if (!res.ok) return setMsg(res.error);
    if (go && res.id) router.push(`/newsroom/articles/${res.id}?created=1`);
    else { setMsg("Applied to the story."); router.refresh(); }
  };
  const headlines = Array.isArray(r.output.headlines) ? (r.output.headlines as { text: string; style: string }[]) : [];

  return (
    <div className="mt-5 border-t-2 border-gray-100 pt-4">
      <div className="mb-3 flex flex-wrap items-center gap-3 text-xs text-gray-500">
        <span className="rounded bg-amber-100 px-2 py-0.5 font-bold text-amber-800">AI suggestion — check before use</span>
        <span>{r.model} · {r.tokens.toLocaleString("en-IN")} tokens · {r.seconds}s</span>
        <button type="button" onClick={() => navigator.clipboard.writeText(text)} className="font-bold text-red underline">Copy all</button>
      </div>

      {r.runId && task.apply && (
        <div className="mb-4 rounded border-s-8 border-red bg-gray-50 p-3 text-sm">
          {task.apply === "apply_seo" && (
            <>
              <p className="mb-2 font-bold">Pick a headline (optional), then apply SEO title, description and tags:</p>
              <label className="block"><input type="radio" name="hl" checked={pick === null} onChange={() => setPick(null)} /> Keep current headline</label>
              {headlines.map((h, i) => <label key={i} className="block"><input type="radio" name="hl" checked={pick === i} onChange={() => setPick(i)} /> {h.text} <span className="text-xs text-gray-500">({h.style.replace("_", " ")})</span></label>)}
              <button disabled={pending} onClick={() => start(async () => after(await applySeo(r.runId!, pick), false))} className="mt-2 rounded-full bg-ink px-4 py-1.5 font-bold text-white">Apply to story</button>
            </>
          )}
          {task.apply === "create_draft" && (
            <button disabled={pending} onClick={() => start(async () => after(await createDraftFromRun(r.runId!), true))} className="rounded-full bg-ink px-4 py-1.5 font-bold text-white">Create draft story from this →</button>
          )}
          {task.apply === "create_translation" && (
            <button disabled={pending} onClick={() => start(async () => after(await createTranslationFromRun(r.runId!), true))} className="rounded-full bg-ink px-4 py-1.5 font-bold text-white">Create this edition as a draft →</button>
          )}
          <p className="mt-2 text-xs text-gray-500">Creates or edits a draft only. Publishing still goes through the normal review workflow.</p>
          {msg && <p role="status" className="mt-2 font-semibold">{msg}</p>}
        </div>
      )}
      <Value v={r.output} languages={languages} />
    </div>
  );
}

const human = (k: string) => k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
const tone: Record<string, string> = {
  high: "bg-red text-white", urgent: "bg-red text-white", hold_for_legal: "bg-red text-white", request_changes: "bg-orange-100 text-orange-800",
  doubtful: "bg-orange-100 text-orange-800", needs_source: "bg-amber-100 text-amber-800", medium: "bg-amber-100 text-amber-800",
  approve_after_fixes: "bg-amber-100 text-amber-800", low: "bg-emerald-100 text-emerald-800", approve: "bg-emerald-100 text-emerald-800", attributed: "bg-emerald-100 text-emerald-800",
};

function Value({ v, languages, depth = 0 }: { v: unknown; languages: Opt[]; depth?: number }) {
  if (v === null || v === undefined || v === "") return <span className="text-gray-400">—</span>;
  if (typeof v === "string") {
    if (tone[v]) return <span className={`rounded px-2 py-0.5 text-xs font-bold ${tone[v]}`}>{human(v)}</span>;
    const long = v.length > 160 || v.includes("\n");
    return long
      ? <div className="group relative"><p className="whitespace-pre-wrap rounded bg-gray-50 p-3 leading-relaxed">{v}</p><Copy text={v} /></div>
      : <span className="whitespace-pre-wrap">{v} <Copy text={v} inline /></span>;
  }
  if (typeof v === "number" || typeof v === "boolean") return <span>{String(v)}</span>;
  if (Array.isArray(v)) {
    if (!v.length) return <span className="text-gray-400">None</span>;
    if (v.every((x) => typeof x === "string")) return <ul className="list-disc space-y-1 ps-5">{v.map((x, i) => <li key={i}><Value v={x} languages={languages} depth={depth + 1} /></li>)}</ul>;
    return <ol className="space-y-2">{v.map((x, i) => <li key={i} className="rounded border border-gray-200 p-3"><Value v={x} languages={languages} depth={depth + 1} /></li>)}</ol>;
  }
  const entries = Object.entries(v as Record<string, unknown>);
  return (
    <dl className={depth === 0 ? "space-y-4 text-sm" : "space-y-1.5"}>
      {entries.map(([k, x]) => (
        <div key={k}>
          <dt className={depth === 0 ? "mb-1 text-xs font-black uppercase tracking-wide text-gray-500" : "inline font-bold"}>{human(k)}{depth > 0 && ": "}</dt>
          <dd className={depth === 0 ? "" : "inline"}><Value v={x} languages={languages} depth={depth + 1} /></dd>
        </div>
      ))}
    </dl>
  );
}

function Copy({ text, inline }: { text: string; inline?: boolean }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" aria-label="Copy" onClick={() => { navigator.clipboard.writeText(text); setDone(true); setTimeout(() => setDone(false), 1500); }}
      className={inline ? "text-xs text-gray-400 hover:text-red" : "absolute end-2 top-2 rounded bg-white px-2 text-xs font-bold text-gray-500 shadow hover:text-red"}>
      {done ? "Copied" : "Copy"}
    </button>
  );
}

function toText(v: unknown, indent = ""): string {
  if (v === null || v === undefined) return "";
  if (typeof v !== "object") return String(v);
  if (Array.isArray(v)) return v.map((x) => `${indent}- ${typeof x === "object" ? `\n${toText(x, indent + "  ")}` : String(x)}`).join("\n");
  return Object.entries(v as Record<string, unknown>).map(([k, x]) => (typeof x === "object" && x !== null ? `${indent}${human(k)}:\n${toText(x, indent + "  ")}` : `${indent}${human(k)}: ${String(x)}`)).join("\n");
}
