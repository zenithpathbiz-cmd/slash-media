// SLASH public email addresses — one place, used by the footer, info pages and structured data.
export const EMAIL = {
  general: "hi@newsslash.in",
  editor: "editor@newsslash.in",
  business: "business@newsslash.in",
  support: "support@newsslash.in",
} as const;

type Desk = { email: string; en: [string, string]; hi: [string, string] };

// [label, what to write about]
export const EMAIL_DESKS: Desk[] = [
  { email: EMAIL.general,
    en: ["General enquiries", "Questions, feedback, careers and anything else about SLASH."],
    hi: ["सामान्य जानकारी", "सवाल, सुझाव, करियर और SLASH से जुड़ी कोई भी बात।"] },
  { email: EMAIL.editor,
    en: ["Newsroom & editor", "News tips, press releases, corrections, content complaints, opinion pitches and reporter applications."],
    hi: ["न्यूज़रूम और संपादक", "ख़बर की सूचना, प्रेस विज्ञप्ति, सुधार, सामग्री से जुड़ी शिकायत, लेख प्रस्ताव और रिपोर्टर आवेदन।"] },
  { email: EMAIL.business,
    en: ["Advertising & partnerships", "Ad bookings, sponsored content, district campaigns, brand and media partnerships."],
    hi: ["विज्ञापन और साझेदारी", "विज्ञापन बुकिंग, प्रायोजित सामग्री, ज़िला अभियान, ब्रांड और मीडिया साझेदारी।"] },
  { email: EMAIL.support,
    en: ["Reader & technical support", "Login or account problems, newsletter, website or app issues, accessibility and advertiser dashboard or billing help."],
    hi: ["पाठक और तकनीकी सहायता", "लॉगिन या खाते की समस्या, न्यूज़लेटर, वेबसाइट या ऐप की दिक़्क़त, सुगम्यता और विज्ञापनदाता डैशबोर्ड या बिलिंग सहायता।"] },
];
