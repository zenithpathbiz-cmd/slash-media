export type Lang = { code: string; name: string; native_name: string; hreflang: string; dir: "ltr" | "rtl"; script: string };

/** Mirrors the seed migration. The database `languages` table is the source of truth at runtime. */
export const DEFAULT_LANGUAGES: Lang[] = [
  { code: "bho", name: "Bhojpuri", native_name: "भोजपुरी", hreflang: "bho", dir: "ltr", script: "Deva" },
  { code: "mai", name: "Maithili", native_name: "मैथिली", hreflang: "mai", dir: "ltr", script: "Deva" },
  { code: "mag", name: "Magahi", native_name: "मगही", hreflang: "mag", dir: "ltr", script: "Deva" },
  { code: "anp", name: "Angika", native_name: "अंगिका", hreflang: "anp", dir: "ltr", script: "Deva" },
  { code: "bajjika", name: "Bajjika", native_name: "बज्जिका", hreflang: "vjk", dir: "ltr", script: "Deva" },
  { code: "hi", name: "Hindi", native_name: "हिंदी", hreflang: "hi", dir: "ltr", script: "Deva" },
  { code: "en", name: "English", native_name: "English", hreflang: "en", dir: "ltr", script: "Latn" },
  { code: "ur", name: "Urdu", native_name: "اردو", hreflang: "ur", dir: "rtl", script: "Arab" },
];
export const DEFAULT_LANG = "hi";

const hi = {
  tagline: "भाषाएँ अनेक, आवाज़ एक।",
  breaking: "ब्रेकिंग",
  latest: "ताज़ा ख़बरें",
  topNews: "बड़ी ख़बरें",
  districts: "ज़िले",
  allDistricts: "सभी ज़िले",
  search: "खोजें",
  searchPlaceholder: "ख़बरें खोजें…",
  results: "परिणाम",
  noResults: "कोई परिणाम नहीं मिला।",
  noArticles: "अभी यहाँ कोई ख़बर प्रकाशित नहीं हुई है।",
  readMore: "पूरी ख़बर पढ़ें",
  views: "बार पढ़ी गई",
  published: "प्रकाशित",
  updated: "अपडेट",
  minRead: "मिनट में पढ़ें",
  source: "स्रोत",
  share: "शेयर करें",
  otherLanguages: "दूसरी भाषाओं में पढ़ें",
  related: "संबंधित ख़बरें",
  sponsored: "प्रायोजित",
  corrections: "सुधार",
  reportError: "ग़लती बताएँ",
  submitTip: "ख़बर भेजें",
  tipTitle: "हमें ख़बर भेजें",
  tipIntro: "आपके इलाक़े में कुछ ऐसा हो रहा है जो लोगों को पता चलना चाहिए? हमें बताइए। हर सूचना की संपादकीय जाँच होती है।",
  tipHeadline: "ख़बर का शीर्षक",
  tipDetails: "पूरी जानकारी",
  tipName: "आपका नाम (वैकल्पिक)",
  tipContact: "फ़ोन या ईमेल (वैकल्पिक)",
  tipLocation: "जगह (गाँव/प्रखंड)",
  tipDistrict: "ज़िला",
  tipConfidential: "मेरी पहचान गोपनीय रखें",
  send: "भेजें",
  tipThanks: "धन्यवाद! आपकी संदर्भ संख्या है:",
  trackTip: "अपनी सूचना की स्थिति देखें",
  reference: "संदर्भ संख्या",
  check: "देखें",
  status: "स्थिति",
  about: "हमारे बारे में",
  editorialPolicy: "संपादकीय नीति",
  correctionsPolicy: "सुधार नीति",
  privacy: "गोपनीयता नीति",
  terms: "नियम और शर्तें",
  grievance: "शिकायत निवारण",
  contact: "संपर्क करें",
  newsroom: "न्यूज़रूम",
  home: "होम",
  language: "भाषा",
};
export type Dict = typeof hi;

const en: Dict = {
  tagline: "Many Languages. One Voice.",
  breaking: "Breaking",
  latest: "Latest News",
  topNews: "Top Stories",
  districts: "Districts",
  allDistricts: "All districts",
  search: "Search",
  searchPlaceholder: "Search news…",
  results: "Results",
  noResults: "No results found.",
  noArticles: "No stories have been published here yet.",
  readMore: "Read full story",
  views: "views",
  published: "Published",
  updated: "Updated",
  minRead: "min read",
  source: "Source",
  share: "Share",
  otherLanguages: "Read in other languages",
  related: "Related stories",
  sponsored: "Sponsored",
  corrections: "Corrections",
  reportError: "Report an error",
  submitTip: "Send a tip",
  tipTitle: "Send us a news tip",
  tipIntro: "Is something happening in your area that people should know about? Tell us. Every tip is verified by our editors before anything is published.",
  tipHeadline: "Headline",
  tipDetails: "Full details",
  tipName: "Your name (optional)",
  tipContact: "Phone or email (optional)",
  tipLocation: "Place (village/block)",
  tipDistrict: "District",
  tipConfidential: "Keep my identity confidential",
  send: "Send",
  tipThanks: "Thank you! Your reference number is:",
  trackTip: "Check your tip's status",
  reference: "Reference number",
  check: "Check",
  status: "Status",
  about: "About SLASH",
  editorialPolicy: "Editorial Policy",
  correctionsPolicy: "Corrections Policy",
  privacy: "Privacy Policy",
  terms: "Terms & Conditions",
  grievance: "Grievance Redressal",
  contact: "Contact Us",
  newsroom: "Newsroom",
  home: "Home",
  language: "Language",
};

const ur: Dict = {
  tagline: "زبانیں کئی، آواز ایک۔",
  breaking: "تازہ ترین",
  latest: "تازہ خبریں",
  topNews: "اہم خبریں",
  districts: "اضلاع",
  allDistricts: "تمام اضلاع",
  search: "تلاش",
  searchPlaceholder: "خبریں تلاش کریں…",
  results: "نتائج",
  noResults: "کوئی نتیجہ نہیں ملا۔",
  noArticles: "یہاں ابھی کوئی خبر شائع نہیں ہوئی۔",
  readMore: "پوری خبر پڑھیں",
  views: "بار پڑھی گئی",
  published: "شائع",
  updated: "اپ ڈیٹ",
  minRead: "منٹ میں پڑھیں",
  source: "ذریعہ",
  share: "شیئر کریں",
  otherLanguages: "دوسری زبانوں میں پڑھیں",
  related: "متعلقہ خبریں",
  sponsored: "اسپانسرڈ",
  corrections: "تصحیحات",
  reportError: "غلطی بتائیں",
  submitTip: "خبر بھیجیں",
  tipTitle: "ہمیں خبر بھیجیں",
  tipIntro: "آپ کے علاقے میں کچھ ایسا ہو رہا ہے جو لوگوں کو معلوم ہونا چاہیے؟ ہمیں بتائیں۔ ہر اطلاع کی ادارتی جانچ ہوتی ہے۔",
  tipHeadline: "خبر کی سرخی",
  tipDetails: "مکمل تفصیل",
  tipName: "آپ کا نام (اختیاری)",
  tipContact: "فون یا ای میل (اختیاری)",
  tipLocation: "جگہ (گاؤں/بلاک)",
  tipDistrict: "ضلع",
  tipConfidential: "میری شناخت خفیہ رکھیں",
  send: "بھیجیں",
  tipThanks: "شکریہ! آپ کا حوالہ نمبر ہے:",
  trackTip: "اپنی اطلاع کی صورتحال دیکھیں",
  reference: "حوالہ نمبر",
  check: "دیکھیں",
  status: "صورتحال",
  about: "ہمارے بارے میں",
  editorialPolicy: "ادارتی پالیسی",
  correctionsPolicy: "تصحیح کی پالیسی",
  privacy: "رازداری کی پالیسی",
  terms: "شرائط و ضوابط",
  grievance: "شکایات کا ازالہ",
  contact: "رابطہ کریں",
  newsroom: "نیوز روم",
  home: "ہوم",
  language: "زبان",
};

/**
 * Bhojpuri, Maithili, Magahi, Angika and Bajjika currently fall back to Hindi
 * interface labels. Article content is written natively by each language desk;
 * these UI labels should be replaced by native-speaking editors (add an entry here).
 */
const DICTS: Record<string, Dict> = { hi, en, ur };

export function t(lang: string): Dict {
  return DICTS[lang] ?? hi;
}

/** Pick a localised name from a {lang: name} JSON object. */
export function localName(names: Record<string, string> | null | undefined, lang: string): string {
  if (!names) return "";
  return names[lang] ?? (lang === "ur" || lang === "en" ? names.en : undefined) ?? names.hi ?? Object.values(names)[0] ?? "";
}

export function formatDate(iso: string | null | undefined, lang: string, withTime = true): string {
  if (!iso) return "";
  const locale = lang === "en" ? "en-IN" : lang === "ur" ? "ur-IN" : "hi-IN";
  return new Intl.DateTimeFormat(locale, {
    day: "numeric", month: "long", year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
    timeZone: "Asia/Kolkata",
  }).format(new Date(iso));
}

export function readingMinutes(body: string): number {
  return Math.max(1, Math.round(body.trim().split(/\s+/).length / 200));
}
