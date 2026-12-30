import type { Dict } from "@/lib/i18n";

export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/** Privacy-friendly YouTube embed (no cookies until the reader presses play). */
export function VideoEmbed({ url, title }: { url: string; title: string }) {
  const id = youtubeId(url);
  if (!id) return null;
  return (
    <div className="my-6 aspect-video overflow-hidden rounded bg-ink">
      <iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title={title} loading="lazy" className="size-full"
        allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen" referrerPolicy="strict-origin-when-cross-origin" />
    </div>
  );
}

const VERDICT_STYLE: Record<string, { bg: string; key: keyof Dict }> = {
  true: { bg: "bg-emerald-600", key: "vTrue" }, mostly_true: { bg: "bg-emerald-500", key: "vMostlyTrue" },
  misleading: { bg: "bg-amber-500", key: "vMisleading" }, false: { bg: "bg-red", key: "vFalse" }, unverified: { bg: "bg-gray-500", key: "vUnverified" },
};

export function FactCheckCard({ fc, d }: { fc: { claim?: string; claimant?: string; verdict: string; explanation?: string }; d: Dict }) {
  const v = VERDICT_STYLE[fc.verdict] ?? VERDICT_STYLE.unverified;
  return (
    <aside className="my-6 overflow-hidden rounded border-2 border-ink" aria-label={d.verdict}>
      {fc.claim && (
        <div className="p-4">
          <p className="text-xs font-black uppercase text-muted">{d.claim}</p>
          <p className="mt-1 text-lg font-semibold">“{fc.claim}”</p>
          {fc.claimant && <p className="mt-1 text-sm text-muted">{d.claimant}: {fc.claimant}</p>}
        </div>
      )}
      <div className={`${v.bg} flex items-center gap-3 p-4 text-white`}>
        <span className="text-xs font-black uppercase opacity-80">/ {d.verdict}</span>
        <span className="text-2xl font-black">{d[v.key]}</span>
      </div>
      {fc.explanation && <p className="p-4 text-sm">{fc.explanation}</p>}
    </aside>
  );
}

export function Gallery({ items, label }: { items: { url: string; caption?: string; credit?: string }[]; label: string }) {
  return (
    <section className="my-8">
      <h2 className="slash-title mb-4">{label}</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        {items.map((g, i) => (
          <figure key={i}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={g.url} alt={g.caption ?? ""} loading="lazy" className="aspect-[4/3] w-full rounded object-cover" />
            {(g.caption || g.credit) && <figcaption className="mt-1 text-sm text-muted">{g.caption}{g.credit && <span className="ms-1 italic">— {g.credit}</span>}</figcaption>}
          </figure>
        ))}
      </div>
    </section>
  );
}
