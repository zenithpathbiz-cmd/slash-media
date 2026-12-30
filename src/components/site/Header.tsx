import Image from "next/image";
import Link from "next/link";
import type { Category } from "@/lib/data";
import { formatDate, localName, t, type Lang } from "@/lib/i18n";

export function Header({ lang, langs, cats }: { lang: string; langs: Lang[]; cats: Category[] }) {
  const d = t(lang);
  const current = langs.find((l) => l.code === lang);
  return (
    <header className="border-b-4 border-ink bg-paper">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2 text-xs text-muted">
        <span suppressHydrationWarning>{formatDate(new Date().toISOString(), lang, false)}</span>
        <div className="flex items-center gap-4">
          <Link href={`/${lang}/saved`} className="hidden font-semibold text-ink hover:text-red sm:inline">☆ {d.saved}</Link>
          <Link href={`/${lang}/archive`} className="hidden font-semibold text-ink hover:text-red sm:inline">{d.archive}</Link>
          <Link href={`/${lang}/tip`} className="font-semibold text-ink hover:text-red">{d.submitTip}</Link>
          <details className="relative">
            <summary className="cursor-pointer list-none font-semibold text-ink hover:text-red" aria-label={d.language}>
              🌐 {current?.native_name ?? lang} ▾
            </summary>
            <ul className="absolute end-0 z-30 mt-2 w-48 rounded border border-line bg-paper p-1 shadow-xl">
              {langs.map((l) => (
                <li key={l.code}>
                  <Link href={`/${l.code}`} hrefLang={l.hreflang} lang={l.hreflang} dir={l.dir}
                    className={`flex justify-between rounded px-3 py-2 text-sm hover:bg-soft ${l.code === lang ? "font-bold text-red" : "text-ink"}`}>
                    <span>{l.native_name}</span><span className="text-xs text-muted" dir="ltr">{l.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </details>
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 pb-3">
        <Link href={`/${lang}`} aria-label="SLASH home" className="shrink-0">
          <Image src="/slash-logo.png" alt="SLASH — Many Languages. One Voice." width={640} height={224} priority className="h-12 w-auto md:h-16" />
        </Link>
        <form action={`/${lang}/search`} className="hidden w-full max-w-xs md:block" role="search">
          <input name="q" type="search" placeholder={d.searchPlaceholder} aria-label={d.search}
            className="w-full rounded-full border-2 border-ink px-4 py-2 text-sm outline-none focus:border-red" />
        </form>
        <Link href={`/${lang}/search`} className="rounded-full border-2 border-ink px-3 py-1.5 text-sm font-bold md:hidden">{d.search}</Link>
      </div>
      <nav aria-label="Sections" className="bg-ink text-white">
        <ul className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-2 text-sm font-semibold [scrollbar-width:none]">
          <li><Link href={`/${lang}`} className="block whitespace-nowrap px-3 py-2.5 hover:bg-red">{d.home}</Link></li>
          {cats.slice(0, 12).map((c) => (
            <li key={c.id}><Link href={`/${lang}/category/${c.slug}`} className="block whitespace-nowrap px-3 py-2.5 hover:bg-red">{localName(c.names, lang)}</Link></li>
          ))}
          <li><Link href={`/${lang}/districts`} className="block whitespace-nowrap px-3 py-2.5 hover:bg-red">{d.districts}</Link></li>
          <li><Link href={`/${lang}/verticals`} className="block whitespace-nowrap px-3 py-2.5 text-red hover:bg-red hover:text-white">/ {d.verticals}</Link></li>
        </ul>
      </nav>
    </header>
  );
}
