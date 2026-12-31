import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../../globals.css";
import { fontVariables } from "@/lib/fonts";
import { Header } from "@/components/site/Header";
import { Footer } from "@/components/site/Footer";
import { BottomNav } from "@/components/site/BottomNav";
import { AdSlot } from "@/components/site/AdSlot";
import { getCategories, getLanguages } from "@/lib/data";
import { SITE_URL } from "@/lib/env";
import { DEFAULT_LANGUAGES, t } from "@/lib/i18n";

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
    url: SITE_URL, logo: `${SITE_URL}/slash-logo.png`, slogan: "Many Languages. One Voice.",
  };
  return (
    <html lang={current.hreflang} dir={current.dir} className={fontVariables}>
      <body className="min-h-screen antialiased">
        <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-red focus:p-3 focus:text-white">Skip to content</a>
        <Header lang={lang} langs={langs} cats={cats} />
        <div className="mx-auto max-w-7xl px-4"><AdSlot slot="leaderboard" lang={lang} className="!my-3" /></div>
        <main id="main" className="mx-auto max-w-7xl px-4 py-6">{children}</main>
        <AdSlot slot="mobile_sticky" lang={lang} />
        <Footer lang={lang} langs={langs} />
        <BottomNav lang={lang} />
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(org) }} />
      </body>
    </html>
  );
}
