"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { browserClient } from "@/lib/supabase/browser";
import { fileStory, type FieldDraft } from "./actions";

type Media = { url: string; kind: "image" | "video" | "audio"; caption: string };
type Src = { name: string; source_type: string; contact: string; is_confidential: boolean };
type Draft = { headline: string; body: string; language_code: string; location_id: string; place: string; assignment_id: string; urgent: boolean; media: Media[]; sources: Src[]; savedAt?: number };
type Opt = { id: string; name: string };

const empty = (lang: string): Draft => ({ headline: "", body: "", language_code: lang, location_id: "", place: "", assignment_id: "", urgent: false, media: [], sources: [] });

export function FieldFile({ uid, languages, districts, assignments, defaultDistrict }: { uid: string; languages: Opt[]; districts: Opt[]; assignments: Opt[]; defaultDistrict: string }) {
  const KEY = `slash-field-draft-${uid}`, OUT = `slash-field-outbox-${uid}`;
  const [d, setD] = useState<Draft>(() => ({ ...empty(languages[0]?.id ?? "hi"), location_id: defaultDistrict }));
  const [outbox, setOutbox] = useState<Draft[]>([]);
  const [online, setOnline] = useState(true);
  const [msg, setMsg] = useState<{ tone: "ok" | "err" | "info"; text: string; id?: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState<{ r: MediaRecorder; started: number } | null>(null);
  const [tick, setTick] = useState(0);
  const loaded = useRef(false);

  // Restore the phone's saved draft and outbox once
  useEffect(() => {
    try {
      const saved = localStorage.getItem(KEY); const out = localStorage.getItem(OUT);
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (saved) setD(JSON.parse(saved));
      if (out) setOutbox(JSON.parse(out));
    } catch { /* storage unavailable */ }
    setOnline(navigator.onLine);
    loaded.current = true;
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, [KEY, OUT]);
  useEffect(() => { if (loaded.current) try { localStorage.setItem(KEY, JSON.stringify({ ...d, savedAt: Date.now() })); } catch { /* full */ } }, [d, KEY]);
  useEffect(() => { if (loaded.current) try { localStorage.setItem(OUT, JSON.stringify(outbox)); } catch { /* full */ } }, [outbox, OUT]);
  useEffect(() => { if (!rec) return; const t = setInterval(() => setTick((x) => x + 1), 1000); return () => clearInterval(t); }, [rec]);

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));

  async function upload(file: Blob, kind: Media["kind"], name: string) {
    if (!navigator.onLine) { setMsg({ tone: "err", text: "Photos, video and audio need internet. Your text is saved on this phone." }); return; }
    if (file.size > 50 * 1024 * 1024) { setMsg({ tone: "err", text: `${name} is over 50 MB. Trim the video or send a shorter clip.` }); return; }
    setMsg({ tone: "info", text: `Uploading ${name}…` });
    const db = browserClient();
    const ext = (name.split(".").pop() ?? "bin").replace(/[^a-z0-9]/gi, "").slice(0, 5).toLowerCase() || "bin";
    const path = `${uid}/field/${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${ext}`;
    const { error } = await db.storage.from("media").upload(path, file, { contentType: file.type, cacheControl: "31536000" });
    if (error) { setMsg({ tone: "err", text: error.message }); return; }
    const url = db.storage.from("media").getPublicUrl(path).data.publicUrl;
    await db.from("media_assets").insert({ storage_path: path, url, kind, mime: file.type, size_bytes: file.size, title: name.slice(0, 200), license: "staff", credit: null, uploaded_by: uid });
    setD((x) => ({ ...x, media: [...x.media, { url, kind, caption: "" }] }));
    setMsg({ tone: "ok", text: `${name} added.` });
  }

  async function toggleRecord() {
    if (rec) { rec.r.stop(); setRec(null); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const type = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/mp4";
      const r = new MediaRecorder(stream, { mimeType: type });
      const chunks: Blob[] = [];
      r.ondataavailable = (e) => chunks.push(e.data);
      r.onstop = () => { stream.getTracks().forEach((t) => t.stop()); void upload(new Blob(chunks, { type }), "audio", `interview.${type === "audio/webm" ? "webm" : "m4a"}`); };
      r.start(); setRec({ r, started: Date.now() }); setTick(0);
    } catch { setMsg({ tone: "err", text: "Microphone permission was refused. Allow it in your browser settings to record interviews." }); }
  }

  const payload = (x: Draft): FieldDraft => ({ ...x, location_id: x.location_id || null, assignment_id: x.assignment_id || null });

  async function send(x: Draft, fromOutbox?: number) {
    if (!navigator.onLine) {
      if (fromOutbox === undefined) { setOutbox((o) => [...o, { ...x, savedAt: Date.now() }]); setD({ ...empty(x.language_code), location_id: x.location_id }); }
      setMsg({ tone: "info", text: "No internet. The story is waiting in your outbox on this phone — send it when you are back online." });
      return;
    }
    setBusy(true);
    try {
      const res = await fileStory(payload(x));
      if (res.error && !res.id) { setMsg({ tone: "err", text: res.error }); return; }
      if (fromOutbox !== undefined) setOutbox((o) => o.filter((_, i) => i !== fromOutbox));
      else setD({ ...empty(x.language_code), location_id: x.location_id });
      setMsg({ tone: res.error ? "err" : "ok", text: res.error ?? (x.urgent ? "Sent as URGENT. Editors have been alerted." : "Sent to the desk. You'll be notified about edits and publishing."), id: res.id });
    } catch {
      if (fromOutbox === undefined) { setOutbox((o) => [...o, { ...x, savedAt: Date.now() }]); setD({ ...empty(x.language_code), location_id: x.location_id }); }
      setMsg({ tone: "info", text: "Connection dropped. The story is saved in your outbox." });
    } finally { setBusy(false); }
  }

  const f = "mt-1 w-full rounded border-2 border-gray-200 px-3 py-3 text-base outline-none focus:border-red";
  const words = d.body.trim() ? d.body.trim().split(/\s+/).length : 0;
  return (
    <div className="mx-auto max-w-xl space-y-5">
      <p className={`rounded px-3 py-2 text-sm font-bold ${online ? "bg-emerald-50 text-emerald-800" : "bg-amber-100 text-amber-900"}`}>
        {online ? "● Online" : "○ Offline — keep writing, everything is saved on this phone"}
      </p>
      {msg && <p role="status" className={`rounded p-3 text-sm ${msg.tone === "err" ? "bg-red/10 text-red" : msg.tone === "ok" ? "bg-emerald-50" : "bg-soft"}`}>{msg.text} {msg.id && <Link href={`/newsroom/articles/${msg.id}`} className="font-bold underline">Open story</Link>}</p>}

      {outbox.length > 0 && (
        <section className="rounded-lg border-2 border-amber-400 bg-white p-4">
          <h2 className="font-black uppercase">Outbox ({outbox.length})</h2>
          <ul className="mt-2 divide-y">{outbox.map((o, i) => (
            <li key={i} className="flex items-center justify-between gap-2 py-2 text-sm"><span className="font-semibold">{o.urgent && "⚡ "}{o.headline || "(no headline)"}</span>
              <span className="flex shrink-0 gap-2"><button type="button" disabled={busy || !online} onClick={() => send(o, i)} className="rounded-full bg-ink px-3 py-1 font-bold text-white disabled:opacity-40">Send</button>
                <button type="button" onClick={() => { setD(o); setOutbox((x) => x.filter((_, j) => j !== i)); }} className="underline">Edit</button></span></li>))}
          </ul>
        </section>
      )}

      <label className={`flex items-center gap-3 rounded-lg border-2 p-3 font-bold ${d.urgent ? "border-red bg-red text-white" : "border-gray-200 bg-white"}`}>
        <input type="checkbox" checked={d.urgent} onChange={(e) => set("urgent", e.target.checked)} className="size-6 accent-white" /> ⚡ Breaking / urgent — alert editors now
      </label>
      <label className="block font-semibold">Headline<input value={d.headline} onChange={(e) => set("headline", e.target.value)} maxLength={300} className={f} /></label>
      <label className="block font-semibold">Story <span className="text-sm font-normal text-gray-500">({words} words)</span>
        <textarea value={d.body} onChange={(e) => set("body", e.target.value)} rows={10} className={f} placeholder="Who, what, where, when, why. Write what you saw and who told you." />
      </label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-semibold">Language<select value={d.language_code} onChange={(e) => set("language_code", e.target.value)} className={f}>{languages.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
        <label className="block text-sm font-semibold">District<select value={d.location_id} onChange={(e) => set("location_id", e.target.value)} className={f}><option value="">—</option>{districts.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
      </div>
      <label className="block text-sm font-semibold">Place / dateline <span className="font-normal text-gray-500">(village, block or town)</span><input value={d.place} onChange={(e) => set("place", e.target.value)} maxLength={200} className={f} /></label>
      {assignments.length > 0 && (
        <label className="block text-sm font-semibold">For assignment<select value={d.assignment_id} onChange={(e) => set("assignment_id", e.target.value)} className={f}><option value="">— none —</option>{assignments.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></label>
      )}

      <section className="rounded-lg bg-white p-4 shadow-sm">
        <h2 className="mb-3 font-black uppercase">Photos, video, interviews</h2>
        <div className="grid grid-cols-3 gap-2 text-center text-sm font-bold">
          <label className="cursor-pointer rounded-lg border-2 border-ink p-3">📷<br />Photo<input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" multiple hidden onChange={async (e) => { for (const file of Array.from(e.target.files ?? [])) await upload(file, "image", file.name); e.target.value = ""; }} /></label>
          <label className="cursor-pointer rounded-lg border-2 border-ink p-3">🎥<br />Video<input type="file" accept="video/mp4,video/webm,video/quicktime" capture="environment" hidden onChange={async (e) => { const file = e.target.files?.[0]; if (file) await upload(file, "video", file.name); e.target.value = ""; }} /></label>
          <button type="button" onClick={toggleRecord} className={`rounded-lg border-2 p-3 ${rec ? "animate-pulse border-red bg-red text-white" : "border-ink"}`}>🎙️<br />{rec ? `Stop ${Math.floor(tick / 60)}:${String(tick % 60).padStart(2, "0")}` : "Record"}</button>
        </div>
        <ul className="mt-3 space-y-2">{d.media.map((m, i) => (
          <li key={m.url} className="flex items-center gap-2 rounded bg-soft p-2 text-sm">
            {m.kind === "image" ? <img src={m.url} alt="" className="size-14 rounded object-cover" /> /* eslint-disable-line @next/next/no-img-element */ : <span className="flex size-14 items-center justify-center rounded bg-ink text-xl">{m.kind === "video" ? "🎥" : "🎙️"}</span>}
            <input value={m.caption} onChange={(e) => set("media", d.media.map((x, j) => j === i ? { ...x, caption: e.target.value } : x))} placeholder={m.kind === "image" ? "Caption: who/what/where" : `${m.kind} clip`} maxLength={300} className="min-w-0 flex-1 rounded border px-2 py-2" disabled={m.kind !== "image"} />
            <button type="button" aria-label="Remove" onClick={() => set("media", d.media.filter((_, j) => j !== i))} className="px-2 text-lg text-red">×</button>
          </li>))}
        </ul>
      </section>

      <section className="rounded-lg bg-white p-4 shadow-sm">
        <h2 className="mb-1 font-black uppercase">Sources</h2>
        <p className="mb-3 text-xs text-gray-500">Seen only by you and your editors. Mark confidential sources — their identity is never published.</p>
        {d.sources.map((s, i) => (
          <div key={i} className="mb-2 grid grid-cols-6 gap-2 text-sm">
            <input value={s.name} onChange={(e) => set("sources", d.sources.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} placeholder="Name / designation" className="col-span-3 rounded border px-2 py-2" />
            <input value={s.contact} onChange={(e) => set("sources", d.sources.map((x, j) => j === i ? { ...x, contact: e.target.value } : x))} placeholder="Phone (optional)" className="col-span-2 rounded border px-2 py-2" />
            <button type="button" onClick={() => set("sources", d.sources.filter((_, j) => j !== i))} className="text-red">×</button>
            <label className="col-span-6 flex items-center gap-2 text-xs"><input type="checkbox" checked={s.is_confidential} onChange={(e) => set("sources", d.sources.map((x, j) => j === i ? { ...x, is_confidential: e.target.checked } : x))} className="accent-red" /> Confidential</label>
          </div>))}
        <button type="button" onClick={() => set("sources", [...d.sources, { name: "", source_type: "person", contact: "", is_confidential: false }])} className="text-sm font-bold text-red underline">+ Add source</button>
      </section>

      <button type="button" disabled={busy || !!rec} onClick={() => send({ ...d, sources: d.sources.filter((s) => s.name.trim()) })}
        className={`min-h-14 w-full rounded-full text-lg font-black text-white disabled:opacity-50 ${d.urgent ? "bg-red" : "bg-ink"}`}>
        {busy ? "Sending…" : online ? (d.urgent ? "⚡ Send urgent story" : "Send to desk") : "Save to outbox"}
      </button>
      <p className="text-center text-xs text-gray-500">Draft saved on this phone{d.savedAt ? ` · ${new Date(d.savedAt).toLocaleTimeString("en-IN")}` : ""}. SLASH never tracks your location.</p>
    </div>
  );
}
