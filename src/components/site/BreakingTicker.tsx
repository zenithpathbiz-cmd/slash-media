import Link from "next/link";
import { articlePath, type ArticleCard } from "@/lib/data";
import { t } from "@/lib/i18n";

export function BreakingTicker({ items, lang }: { items: ArticleCard[]; lang: string }) {
  if (!items.length) return null;
  const loop = [...items, ...items];
  return (
    <div className="flex items-stretch overflow-hidden border-b border-line bg-soft text-sm" role="region" aria-label={t(lang).breaking}>
      <span className="z-10 flex shrink-0 items-center bg-red px-3 font-black uppercase tracking-wider text-white">/ {t(lang).breaking}</span>
      <div className="relative flex-1 overflow-hidden">
        <ul className="ticker-track flex w-max gap-10 whitespace-nowrap py-2 ps-4">
          {loop.map((a, i) => (
            <li key={`${a.id}-${i}`} aria-hidden={i >= items.length}>
              <Link href={articlePath(a)} className="font-semibold hover:text-red" tabIndex={i >= items.length ? -1 : 0}>{a.headline}</Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
