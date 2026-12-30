import Image from "next/image";

export type CardView = {
  card_number: string; full_name: string; role_name: string; district: string; languages: string[];
  photo_url: string | null; issued_at: string; expires_at: string; qrSvg: string; state: string;
};

const fmt = (d: string) => new Date(d).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata", day: "2-digit", month: "short", year: "numeric" });

/** Credit-card shaped (85.6 × 54 mm ratio) press card that prints cleanly. */
export function IdCard({ c }: { c: CardView }) {
  return (
    <div className="id-card mx-auto aspect-[85.6/54] w-full max-w-md overflow-hidden rounded-xl border-2 border-ink bg-white shadow-xl print:shadow-none">
      <div className="flex items-center justify-between bg-ink px-4 py-2">
        <span className="rounded bg-white p-1"><Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="h-6 w-auto" /></span>
        <span className="text-[10px] font-black uppercase tracking-widest text-white">Press · Media ID</span>
      </div>
      <div className="flex gap-3 p-3">
        <div className="relative h-28 w-22 shrink-0 overflow-hidden rounded border-2 border-red bg-soft">
          {c.photo_url
            ? <img src={c.photo_url} alt={c.full_name} className="size-full object-cover" /> // eslint-disable-line @next/next/no-img-element
            : <span className="flex size-full items-center justify-center text-3xl font-black text-gray-300">{c.full_name.slice(0, 1)}</span>}
        </div>
        <div className="min-w-0 flex-1 text-[11px] leading-tight">
          <p className="truncate text-base font-black">{c.full_name}</p>
          <p className="font-bold uppercase text-red">{c.role_name}</p>
          <p className="mt-1.5 text-gray-500">ID No.</p><p className="font-mono font-bold">{c.card_number}</p>
          <p className="mt-1 text-gray-500">Area · Languages</p><p className="truncate font-semibold">{c.district || "—"} · {c.languages.join(", ")}</p>
          <p className="mt-1 text-gray-500">Valid {fmt(c.issued_at)} – <strong className="text-ink">{fmt(c.expires_at)}</strong></p>
        </div>
        <div className="flex w-20 shrink-0 flex-col items-center">
          <div className="size-20" dangerouslySetInnerHTML={{ __html: c.qrSvg }} />
          <p className="mt-0.5 text-center text-[8px] leading-tight text-gray-500">Scan to verify</p>
        </div>
      </div>
      <div className={`h-2 ${c.state === "valid" ? "bg-red" : "bg-gray-400"}`} />
    </div>
  );
}
