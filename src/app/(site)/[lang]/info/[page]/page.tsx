import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSetting } from "@/lib/data";
import { t } from "@/lib/i18n";

export const revalidate = 3600;

type Doc = { title: string; body: string[] };
type Pages = Record<string, { en: Doc; hi: Doc }>;

// Editorial pages state SLASH's own commitments from the project brief.
// Legal pages are placeholders on purpose: they must be written and reviewed by a lawyer before launch.
const LEGAL_PENDING_EN = ["This policy is being finalised with legal counsel and will be published before SLASH's commercial launch."];
const LEGAL_PENDING_HI = ["यह नीति क़ानूनी सलाहकारों के साथ तैयार की जा रही है और SLASH के व्यावसायिक लॉन्च से पहले प्रकाशित की जाएगी।"];

const PAGES: Pages = {
  about: {
    en: { title: "About SLASH", body: [
      "SLASH Media Network is a multilingual digital news platform built for the people of Bihar and the wider Bhojpuri, Maithili, Magahi, Angika and Bajjika-speaking world, alongside Hindi, English and Urdu.",
      "Our promise is in our name and our tagline: Many Languages. One Voice. Each language edition has its own editors and its own stories, written in the way people actually speak.",
      "Technology partner: Zenithpath Business Consulting Pvt. Ltd., Bettiah, West Champaran, Bihar."] },
    hi: { title: "SLASH के बारे में", body: [
      "SLASH मीडिया नेटवर्क एक बहुभाषी डिजिटल समाचार मंच है, जो बिहार और भोजपुरी, मैथिली, मगही, अंगिका व बज्जिका बोलने वाले लोगों के लिए बनाया गया है — साथ में हिंदी, अंग्रेज़ी और उर्दू में भी।",
      "हमारा वादा हमारे नारे में है: भाषाएँ अनेक, आवाज़ एक। हर भाषा संस्करण के अपने संपादक और अपनी ख़बरें हैं, उसी बोली में जिसमें लोग सच में बात करते हैं।",
      "तकनीकी साझेदार: ज़ेनिथपाथ बिज़नेस कंसल्टिंग प्रा. लि., बेतिया, पश्चिम चंपारण, बिहार।"] },
  },
  "editorial-policy": {
    en: { title: "Editorial Policy", body: [
      "Every story is reviewed by an editor before publication. Reporters cannot publish their own work.",
      "We attribute our sources, separate facts from opinion, and label opinion pieces clearly.",
      "Paid content is always labelled “Sponsored”. Advertising never decides what we report.",
      "We do not publish AI-generated stories. Any AI assistance in our newsroom is a draft that a human editor verifies and approves.",
      "We protect confidential sources and the identity of people who send us tips in confidence."] },
    hi: { title: "संपादकीय नीति", body: [
      "हर ख़बर प्रकाशन से पहले संपादक द्वारा जाँची जाती है। रिपोर्टर अपनी ख़बर स्वयं प्रकाशित नहीं कर सकते।",
      "हम स्रोत बताते हैं, तथ्य और राय को अलग रखते हैं, और विचार लेखों को स्पष्ट रूप से चिह्नित करते हैं।",
      "भुगतान वाली सामग्री पर हमेशा “प्रायोजित” लिखा होता है। विज्ञापन यह तय नहीं करते कि हम क्या रिपोर्ट करें।",
      "हम AI से बनी ख़बरें प्रकाशित नहीं करते। न्यूज़रूम में AI की कोई भी मदद केवल मसौदा है, जिसे संपादक जाँचकर मंज़ूरी देते हैं।",
      "हम गोपनीय स्रोतों और गोपनीय रूप से सूचना भेजने वालों की पहचान सुरक्षित रखते हैं।"] },
  },
  "corrections-policy": {
    en: { title: "Corrections Policy", body: [
      "When we get something wrong, we correct it openly. Corrections are listed at the end of the article with the date.",
      "To report an error, use the “Report an error” link on any article or send us a tip."] },
    hi: { title: "सुधार नीति", body: [
      "जब हमसे कोई ग़लती होती है, हम उसे खुलकर सुधारते हैं। सुधार तारीख़ के साथ ख़बर के अंत में दर्ज किए जाते हैं।",
      "ग़लती बताने के लिए किसी भी ख़बर पर “ग़लती बताएँ” लिंक का उपयोग करें।"] },
  },
  privacy: { en: { title: "Privacy Policy", body: LEGAL_PENDING_EN }, hi: { title: "गोपनीयता नीति", body: LEGAL_PENDING_HI } },
  terms: { en: { title: "Terms & Conditions", body: LEGAL_PENDING_EN }, hi: { title: "नियम और शर्तें", body: LEGAL_PENDING_HI } },
  grievance: { en: { title: "Grievance Redressal", body: [] }, hi: { title: "शिकायत निवारण", body: [] } },
  contact: { en: { title: "Contact Us", body: [] }, hi: { title: "संपर्क करें", body: [] } },
};

type P = { params: Promise<{ lang: string; page: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { lang, page } = await params;
  const p = PAGES[page];
  return p ? { title: (lang === "en" ? p.en : p.hi).title } : {};
}

export default async function InfoPage({ params }: P) {
  const { lang, page } = await params;
  const p = PAGES[page];
  if (!p) notFound();
  const doc = lang === "en" || lang === "ur" ? p.en : p.hi;
  const officer = page === "grievance" || page === "contact"
    ? await getSetting<{ name: string; email: string; phone: string; address: string }>("grievance_officer") : null;
  return (
    <article className="mx-auto max-w-3xl">
      <h1 className="slash-title mb-6 text-3xl">{doc.title}</h1>
      <div className="prose-news">{doc.body.map((para, i) => <p key={i}>{para}</p>)}</div>
      {(page === "grievance" || page === "contact") && (
        officer?.name || officer?.email ? (
          <dl className="mt-4 grid gap-2 rounded border-2 border-ink p-5">
            {officer.name && <><dt className="text-sm text-muted">{page === "grievance" ? "Grievance Officer" : "Name"}</dt><dd className="font-bold">{officer.name}</dd></>}
            {officer.email && <><dt className="text-sm text-muted">Email</dt><dd><a className="text-red underline" href={`mailto:${officer.email}`}>{officer.email}</a></dd></>}
            {officer.phone && <><dt className="text-sm text-muted">Phone</dt><dd dir="ltr">{officer.phone}</dd></>}
            {officer.address && <><dt className="text-sm text-muted">Address</dt><dd>{officer.address}</dd></>}
          </dl>
        ) : <p className="text-muted">{lang === "en" ? LEGAL_PENDING_EN[0] : LEGAL_PENDING_HI[0]}</p>
      )}
      <p className="mt-8 text-sm text-muted">{t(lang).tagline}</p>
    </article>
  );
}
