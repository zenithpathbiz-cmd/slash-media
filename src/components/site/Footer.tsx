import Image from "next/image";
import Link from "next/link";
import { t, type Lang } from "@/lib/i18n";
import { NewsletterForm } from "./NewsletterForm";
import { VisitCounter } from "./VisitCounter";
import { EMAIL_DESKS } from "@/lib/contact";

export function Footer({ lang, langs }: { lang: string; langs: Lang[] }) {
  const d = t(lang);
  const en = lang === "en" || lang === "ur";
  const pages: [string, string][] = [
    ["about", d.about], ["mission", en ? "Our Mission" : "हमारा मिशन"], ["team", en ? "Our Team" : "हमारी टीम"],
    ["editorial-policy", d.editorialPolicy], ["corrections-policy", d.correctionsPolicy], ["fact-check-policy", en ? "Fact-check Policy" : "फ़ैक्ट-चेक नीति"],
    ["ownership", en ? "Ownership & Funding" : "स्वामित्व और फ़ंडिंग"], ["advertise", en ? "Advertise With Us" : "विज्ञापन दें"],
    ["become-reporter", en ? "Become a Reporter" : "रिपोर्टर बनें"], ["write-for-us", en ? "Write for Us" : "हमारे लिए लिखें"], ["careers", en ? "Careers" : "करियर"],
    ["privacy", d.privacy], ["terms", d.terms], ["cookies", en ? "Cookie Policy" : "कुकी नीति"], ["sponsorship-disclosure", en ? "Sponsorship Disclosure" : "प्रायोजन घोषणा"],
    ["copyright", en ? "Copyright" : "कॉपीराइट"], ["accessibility", en ? "Accessibility" : "सुगम्यता"], ["grievance", d.grievance], ["contact", d.contact],
  ];
  return (
    <footer className="mt-16 bg-ink pb-20 text-white md:pb-0">
      <div className="border-b border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-8 md:flex md:items-center md:justify-between md:gap-8">
          <div><p className="text-xl font-black">/ {d.newsletterTitle}</p><p className="text-sm text-white/70">{d.newsletterIntro}</p></div>
          <div className="mt-4 md:mt-0 md:w-[28rem]"><NewsletterForm lang={lang} d={d} compact /></div>
        </div>
      </div>
      <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 md:grid-cols-3">
        <div>
          <div className="inline-block rounded bg-white p-2"><Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="h-10 w-auto" /></div>
          <p className="mt-3 text-sm text-white/70">SLASH Media Network — {d.tagline}</p>
          <ul className="mt-4 space-y-1 text-sm">
            {EMAIL_DESKS.map((desk) => (
              <li key={desk.email}><span className="text-white/50">{(en ? desk.en : desk.hi)[0]}: </span><a href={`mailto:${desk.email}`} dir="ltr" className="text-white/80 hover:text-red">{desk.email}</a></li>
            ))}
          </ul>
        </div>
        <ul className="grid grid-cols-2 gap-2 text-sm">
          {pages.map(([slug, label]) => (
            <li key={slug}><Link href={`/${lang}/info/${slug}`} className="text-white/80 hover:text-red">{label}</Link></li>
          ))}
          <li><Link href={`/${lang}/tip`} className="text-white/80 hover:text-red">{d.submitTip}</Link></li>
          <li><Link href={`/${lang}/archive`} className="text-white/80 hover:text-red">{d.archive}</Link></li>
          <li><Link href={`/${lang}/verticals`} className="text-white/80 hover:text-red">{d.verticals}</Link></li>
        </ul>
        <ul className="flex flex-wrap content-start gap-2 text-sm">
          {langs.map((l) => (
            <li key={l.code}><Link href={`/${l.code}`} hrefLang={l.hreflang} className="rounded border border-white/20 px-2 py-1 hover:border-red hover:text-red">{l.native_name}</Link></li>
          ))}
        </ul>
      </div>
      <div className="flex justify-center border-t border-white/10 px-4 pt-4">
        <VisitCounter label={en ? "Total Visits" : "कुल विज़िट"} locale="en-IN" />
      </div>
      <div className="px-4 py-4 text-center text-xs text-white/50">
        © {new Date().getFullYear()} SLASH Media Network · Technology partner: Zenithpath Business Consulting Pvt. Ltd.
      </div>
    </footer>
  );
}
