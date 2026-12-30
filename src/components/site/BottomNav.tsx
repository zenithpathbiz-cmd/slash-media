import Link from "next/link";
import { t } from "@/lib/i18n";

/** Thumb-friendly navigation for phones. */
export function BottomNav({ lang }: { lang: string }) {
  const d = t(lang);
  const items: [string, string, string][] = [
    [`/${lang}`, "⌂", d.home], [`/${lang}/districts`, "◎", d.districts],
    [`/${lang}/search`, "⌕", d.search], [`/${lang}/tip`, "✎", d.submitTip],
  ];
  return (
    <nav aria-label="Quick navigation" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t-2 border-ink bg-paper md:hidden">
      {items.map(([href, icon, label]) => (
        <Link key={href} href={href} className="flex min-h-14 flex-col items-center justify-center text-[11px] font-semibold active:text-red">
          <span className="text-xl leading-none" aria-hidden>{icon}</span>{label}
        </Link>
      ))}
    </nav>
  );
}
