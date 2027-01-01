import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getSetting } from "@/lib/data";
import { t } from "@/lib/i18n";
import { EMAIL_DESKS } from "@/lib/contact";

// Turns any address in a paragraph into a mailto link.
function withEmails(text: string) {
  return text.split(/([a-z0-9._-]+@newsslash\.in)/g).map((part, i) =>
    i % 2 ? <a key={i} className="text-red underline" href={`mailto:${part}`} dir="ltr">{part}</a> : part);
}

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
      "To report an error, use the “Report an error” link on any article, send us a tip, or email editor@newsslash.in."] },
    hi: { title: "सुधार नीति", body: [
      "जब हमसे कोई ग़लती होती है, हम उसे खुलकर सुधारते हैं। सुधार तारीख़ के साथ ख़बर के अंत में दर्ज किए जाते हैं।",
      "ग़लती बताने के लिए किसी भी ख़बर पर “ग़लती बताएँ” लिंक का उपयोग करें या editor@newsslash.in पर ईमेल करें।"] },
  },
  mission: {
    en: { title: "Our Mission", body: [
      "To give the people of Bihar and the Bhojpuri, Maithili, Magahi, Angika and Bajjika-speaking regions reliable news in their own language.",
      "To report from the ground: districts, blocks and villages, not only capitals.",
      "To keep journalism independent of advertising, and to correct our mistakes openly."] },
    hi: { title: "हमारा मिशन", body: [
      "बिहार और भोजपुरी, मैथिली, मगही, अंगिका व बज्जिका भाषी इलाक़ों के लोगों को उनकी अपनी भाषा में भरोसेमंद ख़बरें देना।",
      "ज़मीन से रिपोर्टिंग: सिर्फ़ राजधानी नहीं, ज़िले, प्रखंड और गाँव तक।",
      "पत्रकारिता को विज्ञापन से स्वतंत्र रखना और अपनी ग़लतियों को खुलकर सुधारना।"] },
  },
  team: {
    en: { title: "Our Team", body: ["SLASH is built by language desks for each edition, district reporters and stringers, editors, fact-checkers and a technology team from Zenithpath Business Consulting.", "Reporter profiles appear on every story they write."] },
    hi: { title: "हमारी टीम", body: ["SLASH को हर संस्करण की भाषा डेस्क, ज़िला रिपोर्टर और स्ट्रिंगर, संपादक, फ़ैक्ट-चेकर और ज़ेनिथपाथ बिज़नेस कंसल्टिंग की तकनीकी टीम मिलकर बनाती है।", "हर रिपोर्टर की प्रोफ़ाइल उनकी ख़बर पर दिखती है।"] },
  },
  "fact-check-policy": {
    en: { title: "Fact-check Policy", body: [
      "We check claims that are viral, consequential or made by people in public life.",
      "Every fact-check names the claim, who made it, how we checked it and a clear verdict: True, Mostly true, Misleading, False or Unverified.",
      "We rely on primary documents, official records and on-the-ground verification, and we link sources wherever we can.",
      "Fact-checks are reviewed by a second editor before publication. Corrections follow our Corrections Policy."] },
    hi: { title: "फ़ैक्ट-चेक नीति", body: [
      "हम उन दावों की जाँच करते हैं जो वायरल हों, असरदार हों या सार्वजनिक जीवन के लोगों ने किए हों।",
      "हर फ़ैक्ट-चेक में दावा, दावा करने वाला, जाँच का तरीका और साफ़ फ़ैसला होता है: सच, ज़्यादातर सच, भ्रामक, झूठ या पुष्टि नहीं।",
      "हम मूल दस्तावेज़ों, सरकारी रिकॉर्ड और ज़मीनी पुष्टि पर भरोसा करते हैं और जहाँ संभव हो स्रोत देते हैं।",
      "प्रकाशन से पहले हर फ़ैक्ट-चेक दूसरे संपादक द्वारा जाँचा जाता है।"] },
  },
  "sponsorship-disclosure": {
    en: { title: "Sponsorship Disclosure", body: ["Any content paid for by an advertiser is labelled “Sponsored” at the top of the story and on every card that links to it.", "Sponsors do not review or approve our journalism.", "Sponsorship enquiries: business@newsslash.in."] },
    hi: { title: "प्रायोजन घोषणा", body: ["विज्ञापनदाता द्वारा भुगतान की गई हर सामग्री पर ख़बर के ऊपर और हर लिंक कार्ड पर “प्रायोजित” लिखा होता है।", "प्रायोजक हमारी पत्रकारिता की समीक्षा या मंज़ूरी नहीं करते।", "प्रायोजन के लिए संपर्क: business@newsslash.in।"] },
  },
  accessibility: {
    en: { title: "Accessibility", body: ["We aim to meet WCAG 2.2 AA: readable contrast, keyboard navigation, adjustable text size, dark mode, screen-reader labels and right-to-left support for Urdu.", "If something doesn't work for you, please tell us at support@newsslash.in."] },
    hi: { title: "सुगम्यता", body: ["हमारा लक्ष्य WCAG 2.2 AA मानक है: पढ़ने लायक़ कंट्रास्ट, कीबोर्ड नेविगेशन, अक्षर का आकार बदलने की सुविधा, डार्क मोड, स्क्रीन-रीडर लेबल और उर्दू के लिए दाएँ से बाएँ लेआउट।", "अगर कुछ ठीक से काम न करे, तो support@newsslash.in पर हमें बताएँ।"] },
  },
  "become-reporter": {
    en: { title: "Become a Reporter", body: ["SLASH is building a network of reporters and stringers in every district of Bihar, Jharkhand and Uttar Pradesh.", "You need a smartphone, a good knowledge of your area, and fluency in at least one of our languages.", "Apply online from your phone at /newsroom/login → “Join as reporter”: fill in your profile, coverage area and languages, upload your ID and photo, and accept the reporter agreement. Approved reporters get a SLASH ID number and a digital ID card that anyone can verify by scanning its QR code. SLASH never charges a fee to join.", "Questions about joining? Write to editor@newsslash.in."] },
    hi: { title: "रिपोर्टर बनें", body: ["SLASH बिहार, झारखंड और उत्तर प्रदेश के हर ज़िले में रिपोर्टरों और स्ट्रिंगरों का नेटवर्क बना रहा है।", "आपके पास स्मार्टफ़ोन, अपने इलाक़े की अच्छी जानकारी और हमारी किसी एक भाषा पर पकड़ होनी चाहिए।", "अपने फ़ोन से /newsroom/login पर “Join as reporter” चुनकर आवेदन करें: प्रोफ़ाइल, कवरेज क्षेत्र और भाषाएँ भरें, पहचान पत्र व फ़ोटो अपलोड करें और रिपोर्टर अनुबंध स्वीकार करें। स्वीकृत रिपोर्टरों को SLASH आईडी नंबर और डिजिटल आईडी कार्ड मिलता है, जिसे QR कोड स्कैन करके कोई भी सत्यापित कर सकता है। SLASH जुड़ने का कोई शुल्क नहीं लेता।", "जुड़ने से जुड़े सवाल editor@newsslash.in पर भेजें।"] },
  },
  "write-for-us": {
    en: { title: "Write for Us", body: ["We welcome opinion pieces, explainers and ground reports from writers, researchers and citizens.", "Send a short pitch to editor@newsslash.in, or through Send a tip with the subject “Pitch”. Published pieces carry your name and follow our Editorial Policy."] },
    hi: { title: "हमारे लिए लिखें", body: ["हम लेखकों, शोधकर्ताओं और नागरिकों से विचार लेख, व्याख्या और ज़मीनी रिपोर्ट आमंत्रित करते हैं।", "editor@newsslash.in पर या “ख़बर भेजें” पेज से विषय “Pitch” के साथ छोटा प्रस्ताव भेजें। प्रकाशित लेख आपके नाम से छपते हैं।"] },
  },
  careers: {
    en: { title: "Careers", body: ["We are hiring editors, reporters, translators and video journalists for our language desks. Openings will be listed here.", "To apply, email your CV and the role you want to hi@newsslash.in."] },
    hi: { title: "करियर", body: ["हम अपनी भाषा डेस्क के लिए संपादक, रिपोर्टर, अनुवादक और वीडियो पत्रकार नियुक्त कर रहे हैं। रिक्तियाँ यहाँ प्रकाशित होंगी।", "आवेदन के लिए अपना CV और पद का नाम hi@newsslash.in पर भेजें।"] },
  },
  advertise: {
    en: { title: "Advertise With Us", body: ["Reach readers across Bihar in eight languages, by district, language or topic: homepage and article banners, sponsored stories (always labelled), newsletter sponsorship and district campaigns.", "Book online at newsslash.in/advertiser: create an account, choose editions, districts and dates, see an instant estimate, upload your ad and track views and clicks live. Every ad is reviewed by our team and labelled “Advertisement”. GST invoices and payment receipts are available in your dashboard.", "For custom packages, sponsored stories and partnerships, write to business@newsslash.in. For help with your advertiser account or billing, write to support@newsslash.in."] },
    hi: { title: "विज्ञापन दें", body: ["आठ भाषाओं में बिहार भर के पाठकों तक पहुँचिए, ज़िले, भाषा या विषय के हिसाब से: होमपेज और ख़बर बैनर, प्रायोजित ख़बरें (हमेशा चिह्नित), न्यूज़लेटर प्रायोजन और ज़िला अभियान।", "newsslash.in/advertiser पर ऑनलाइन बुक करें: खाता बनाइए, भाषा, ज़िले और तारीख़ चुनिए, तुरंत अनुमानित क़ीमत देखिए, अपना विज्ञापन अपलोड कीजिए और व्यूज़ व क्लिक लाइव देखिए। हर विज्ञापन की जाँच हमारी टीम करती है और उस पर “विज्ञापन” लिखा रहता है। GST इनवॉइस और रसीदें आपके डैशबोर्ड में मिलती हैं।", "कस्टम पैकेज, प्रायोजित ख़बरों और साझेदारी के लिए business@newsslash.in पर लिखें। विज्ञापनदाता खाते या बिलिंग में मदद के लिए support@newsslash.in पर लिखें।"] },
  },
  ownership: { en: { title: "Ownership & Funding", body: ["Ownership and funding details for SLASH Media Network will be published here before commercial launch."] }, hi: { title: "स्वामित्व और फ़ंडिंग", body: ["SLASH मीडिया नेटवर्क के स्वामित्व और फ़ंडिंग का विवरण व्यावसायिक लॉन्च से पहले यहाँ प्रकाशित किया जाएगा।"] } },
  cookies: { en: { title: "Cookie Policy", body: LEGAL_PENDING_EN }, hi: { title: "कुकी नीति", body: LEGAL_PENDING_HI } },
  copyright: { en: { title: "Copyright", body: LEGAL_PENDING_EN }, hi: { title: "कॉपीराइट", body: LEGAL_PENDING_HI } },
  privacy: { en: { title: "Privacy Policy", body: LEGAL_PENDING_EN }, hi: { title: "गोपनीयता नीति", body: LEGAL_PENDING_HI } },
  terms: { en: { title: "Terms & Conditions", body: LEGAL_PENDING_EN }, hi: { title: "नियम और शर्तें", body: LEGAL_PENDING_HI } },
  grievance: { en: { title: "Grievance Redressal", body: ["Complaints about any story or content on SLASH can be sent to editor@newsslash.in. We acknowledge every grievance and respond within the time set by the IT Rules, 2021."] }, hi: { title: "शिकायत निवारण", body: ["SLASH की किसी भी ख़बर या सामग्री से जुड़ी शिकायत editor@newsslash.in पर भेजें। हम हर शिकायत की पावती देते हैं और IT नियम, 2021 में तय समय के भीतर जवाब देते हैं।"] } },
  contact: { en: { title: "Contact Us", body: ["Write to the right desk and we will get back to you faster."] }, hi: { title: "संपर्क करें", body: ["सही डेस्क को लिखें, ताकि हम आपको जल्दी जवाब दे सकें।"] } },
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
      <div className="prose-news">{doc.body.map((para, i) => <p key={i}>{withEmails(para)}</p>)}</div>
      {page === "contact" && (
        <ul className="my-6 grid gap-3 sm:grid-cols-2">
          {EMAIL_DESKS.map((desk) => { const [label, about] = lang === "en" || lang === "ur" ? desk.en : desk.hi; return (
            <li key={desk.email} className="rounded border-2 border-ink p-4">
              <p className="font-bold">{label}</p>
              <a className="break-all text-red underline" href={`mailto:${desk.email}`} dir="ltr">{desk.email}</a>
              <p className="mt-1 text-sm text-muted">{about}</p>
            </li>); })}
        </ul>
      )}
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
