import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { parseBlocks, type Block } from "@/lib/blocks";
import { Poll } from "./Poll";
import { VideoEmbed } from "./StoryParts";
import { AdSlot } from "./AdSlot";

export type AdContext = { lang: string; locationId?: string | null; categoryId?: string | null };
export type RelatedMap = Record<string, { href: string; headline: string; image?: string | null }>;

function host(url: string) { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } }

function BlockView({ b, related, ad }: { b: Block; related: RelatedMap; ad?: AdContext }) {
  switch (b.type) {
    case "md": return <ReactMarkdown remarkPlugins={[remarkGfm]}>{b.text}</ReactMarkdown>;
    case "youtube": return <VideoEmbed url={b.url} title="Video" />;
    case "audio": return <audio controls preload="none" src={b.url} className="my-6 w-full" />;
    case "video": return <video controls preload="metadata" playsInline src={b.url} className="my-6 aspect-video w-full rounded bg-ink" />;
    case "embed": return (
      <a href={b.url} target="_blank" rel="noopener noreferrer nofollow" className="not-prose my-6 block rounded border-2 border-ink p-4 no-underline hover:border-red">
        <span className="text-xs font-black uppercase text-red">/ {host(b.url)}</span>
        <span className="mt-1 block break-all text-sm text-muted">{b.url}</span>
      </a>
    );
    case "image": return (
      <figure className="my-6">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={b.url} alt={b.caption ?? ""} loading="lazy" className="w-full rounded" />
        {(b.caption || b.credit) && <figcaption className="mt-1 text-sm text-muted">{b.caption}{b.credit && <span className="ms-1 italic">— {b.credit}</span>}</figcaption>}
      </figure>
    );
    case "quote": return (
      <figure className="my-8 border-y-4 border-ink py-4 text-center">
        <blockquote className="font-[family-name:var(--font-display)] text-2xl font-extrabold leading-snug">“{b.text}”</blockquote>
        {b.who && <figcaption className="mt-2 text-sm font-bold text-red">— {b.who}</figcaption>}
      </figure>
    );
    case "related": {
      const r = related[b.slug];
      if (!r) return null;
      return (
        <Link href={r.href} className="my-6 flex items-center gap-3 rounded bg-soft p-3 no-underline hover:bg-red/10">
          {r.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={r.image} alt="" className="h-16 w-24 rounded object-cover" />
          )}
          <span><span className="block text-xs font-black uppercase text-red">/ Also read</span><span className="font-bold text-ink">{r.headline}</span></span>
        </Link>
      );
    }
    case "poll": return <Poll id={b.id} />;
    case "ad": return ad ? <AdSlot slot="article_inline" lang={ad.lang} locationId={ad.locationId} categoryId={ad.categoryId} /> : <div data-ad-slot="article-inline" aria-hidden className="my-6 empty:hidden" />;
    case "source": return <p className="my-3 text-sm text-muted">📄 {b.url ? <a href={b.url} target="_blank" rel="noopener noreferrer">{b.name}</a> : b.name}</p>;
    case "timeline": return (
      <ol className="not-prose my-8 border-s-4 border-red ps-5">
        {b.items.map((it, i) => (
          <li key={i} className="relative mb-4"><span className="absolute -start-[1.85rem] top-1.5 size-3 rounded-full bg-red" />
            <p className="text-xs font-black uppercase text-red">{it.when}</p><p className="font-semibold">{it.what}</p></li>
        ))}
      </ol>
    );
  }
}

export function StoryBody({ body, related = {}, ad }: { body: string; related?: RelatedMap; ad?: AdContext }) {
  const blocks = parseBlocks(body);
  return <div className="prose-news">{blocks.map((b, i) => <BlockView key={i} b={b} related={related} ad={ad} />)}</div>;
}
