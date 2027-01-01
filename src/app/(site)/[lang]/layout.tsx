import type { Metadata, Viewport } from "next";
import { EMAIL } from "@/lib/contact";
import { notFound } from "next/navigation";
import Script from "next/script";
import "../../globals.css";
import { fontVariables } from "@/lib/fonts";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { BottomNav } from "@/components/site/BottomNav";
import { AdSlot } from "@/components/site/AdSlot";
import { getCategories, getLanguages } from "@/lib/data";
import { SITE_URL } from "@/lib/env";
import { DEFAULT_LANGUAGES, t } from "@/lib/i18n";

// Google Tag Manager container (GA4 and other tags are managed inside GTM).
const GTM_ID = "GTM-KC26Z58J";

export const revalidate = 300;
export async function generateStaticParams() {
  return DEFAULT_LANGUAGES.map((l) => ({ lang: l.code }));
}

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  const langs = await getLanguages();
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: `SLASH — ${t(lang).tagline}`, template: "%s | SLASH" },
    description: "SLASH Media Network — multilingual news from Bihar and beyond in Bhojpuri, Maithili, Magahi, Angika, Bajjika, Hindi, English and Urdu.",
    alternates: {
      canonical: `/${lang}`,
      languages: Object.fromEntries(langs.map((l) => [l.hreflang, `/${l.code}`])),
      types: { "application/rss+xml": `/${lang}/rss.xml` },
    },
    openGraph: { siteName: "SLASH", type: "website", images: ["/slash-logo.png"] },
    manifest: "/manifest.webmanifest",
    verification: { google: "ZY3UFVBE2mUg3Sn327c3woBZaxlls_YpVMalG-DTyW0" },
  };
}

export const viewport: Viewport = { themeColor: "#FF3030", width: "device-width", initialScale: 1 };

export default async function SiteLayout({ children, params }: { children: React.ReactNode; params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const [langs, cats] = await Promise.all([getLanguages(), getCategories()]);
  const current = langs.find((l) => l.code === lang);
  if (!current) notFound();
  const org = {
    "@context": "https://schema.org", "@type": "NewsMediaOrganization", name: "SLASH Media Network",
    url: SITE_URL, logo: `${SITE_URL}/slash-logo.png`, slogan: "Many Languages. One Voice.", email: EMAIL.general,
    contactPoint: [
      { "@type": "ContactPoint", contactType: "customer support", email: EMAIL.support, availableLanguage: ["hi", "en"] },
      { "@type": "ContactPoint", contactType: "editorial", email: EMAIL.editor },
      { "@type": "ContactPoint", contactType: "sales", email: EMAIL.business },
    ],
  };
  return (
    <html lang={current.hreflang} dir={current.dir} className={fontVariables}>
      <body className="min-h-screen antialiased">
        <noscript><iframe src={`https://www.googletagmanager.com/ns.html?id=${GTM_ID}`} height="0" width="0" style={{ display: "none", visibility: "hidden" }} title="gtm" /></noscript>
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-red focus:p-3 focus:text-white">Skip to content</a>
        <Header lang={lang} langs={langs} cats={cats} />
        <div className="mx-auto max-w-7xl px-4"><AdSlot slot="leaderboard" lang={lang} className="!my-3" /></div>
        <main id="main" className="mx-auto max-w-7xl px-4 py-6">{children}</main>
        <AdSlot slot="mobile_sticky" lang={lang} />
        <Footer lang={lang} langs={langs} />
        <BottomNav lang={lang} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org) }} />
        <Script id="gtm" strategy="afterInteractive">{`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${GTM_ID}');`}</Script>
      </body>
    </html>
  );
}
