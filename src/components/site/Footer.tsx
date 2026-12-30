import Image from "next/image";
import Link from "next/link";
import { t, type Lang } from "@/lib/i18n";

export function Footer({ lang, langs }: { lang: string; langs: Lang[] }) {
  const d = t(lang);
  const pages: [string, string][] = [
    ["about", d.about], ["editorial-policy", d.editorialPolicy], ["corrections-policy", d.correctionsPolicy],
    ["privacy", d.privacy], ["terms", d.terms], ["grievance", d.grievance], ["contact", d.contact],
  ];
  return (
    <footer className="mt-16 bg-ink pb-20 text-white md:pb-0">
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-3">
        <div>
          <div className="inline-block rounded bg-white p-2"><Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="h-10 w-auto" /></div>
          <p className="mt-3 text-sm text-white/70">SLASH Media Network — {d.tagline}</p>
        </div>
        <ul className="grid grid-cols-2 gap-2 text-sm">
          {pages.map(([slug, label]) => (
            <li key={slug}><Link href={`/${lang}/info/${slug}`} className="text-white/80 hover:text-red">{label}</Link></li>
          ))}
          <li><Link href={`/${lang}/tip`} className="text-white/80 hover:text-red">{d.submitTip}</Link></li>
        </ul>
        <ul className="flex flex-wrap content-start gap-2 text-sm">
          {langs.map((l) => (
            <li key={l.code}><Link href={`/${l.code}`} hrefLang={l.hreflang} className="rounded border border-white/20 px-2 py-1 hover:border-red hover:text-red">{l.native_name}</Link></li>
          ))}
        </ul>
      </div>
      <div className="border-t border-white/10 px-4 py-4 text-center text-xs text-white/50">
        © {new Date().getFullYear()} SLASH Media Network · Technology partner: Zenithpath Business Consulting Pvt. Ltd.
      </div>
    </footer>
  );
}
