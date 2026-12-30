// Starting structures for common story types. Editors replace the guidance text.
export const TEMPLATES: Record<string, { label: string; type: string; body: string }> = {
  news: { label: "News report", type: "news", body: "पहला पैराग्राफ़: क्या हुआ, कहाँ, कब, किसके साथ। (What, where, when, who)\n\n## पूरा मामला\n\nविस्तार और पृष्ठभूमि।\n\n{{quote अधिकारी या प्रत्यक्षदर्शी का बयान | नाम, पद}}\n\n## आगे क्या\n\nअगला कदम / असर।" },
  breaking: { label: "Breaking news", type: "breaking", body: "**अभी की जानकारी:** एक पंक्ति में ख़बर।\n\n- पुष्टि किसने की:\n- कहाँ:\n- कब:\n\nयह ख़बर अपडेट की जा रही है।" },
  ground_report: { label: "Ground report", type: "ground_report", body: "दृश्य से शुरुआत: रिपोर्टर ने मौक़े पर क्या देखा।\n\n## लोग क्या कह रहे हैं\n\n{{quote स्थानीय निवासी का बयान | नाम, गाँव}}\n\n## आँकड़े और दस्तावेज़\n\n| विषय | आँकड़ा |\n|---|---|\n| | |\n\n## प्रशासन का पक्ष\n\nसरकारी पक्ष ज़रूर लें।" },
  fact_check: { label: "Fact check", type: "fact_check", body: "## दावा क्या है\n\nवायरल पोस्ट / बयान का विवरण (लिंक: {{embed https://}})\n\n## हमने कैसे जाँचा\n\n1. \n2. \n\n## सच क्या है\n\nनिष्कर्ष, सबूत के साथ।\n\n{{source दस्तावेज़ का नाम | https://}}" },
  interview: { label: "Interview (Q&A)", type: "interview", body: "परिचय: कौन हैं और यह बातचीत क्यों।\n\n**सवाल:** \n\n**जवाब:** \n\n**सवाल:** \n\n**जवाब:** " },
  explainer: { label: "Explainer", type: "explainer", body: "## मामला क्या है\n\n## यह क्यों ज़रूरी है\n\n## अब तक क्या हुआ\n\n{{timeline}}\n2026-01-01 | पहली घटना\n{{/timeline}}\n\n## आगे क्या होगा" },
  opinion: { label: "Opinion", type: "opinion", body: "तर्क का सार पहले पैराग्राफ़ में।\n\n## तर्क\n\n## विरोधी पक्ष\n\n## निष्कर्ष\n\n*लेखक परिचय: *" },
};
