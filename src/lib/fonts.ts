import localFont from "next/font/local";

// Self-hosted brand fonts (no third-party font requests, works on slow networks).
export const inter = localFont({
  src: "../../node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  weight: "100 900", variable: "--font-inter", display: "swap",
});
export const interTight = localFont({
  src: "../../node_modules/@fontsource-variable/inter-tight/files/inter-tight-latin-wght-normal.woff2",
  weight: "100 900", variable: "--font-inter-tight", display: "swap",
});
export const devanagari = localFont({
  src: "../../node_modules/@fontsource-variable/noto-sans-devanagari/files/noto-sans-devanagari-devanagari-wght-normal.woff2",
  weight: "100 900", variable: "--font-deva", display: "swap",
});
export const nastaliq = localFont({
  src: [
    { path: "../../node_modules/@fontsource/noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-400-normal.woff2", weight: "400" },
    { path: "../../node_modules/@fontsource/noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-700-normal.woff2", weight: "700" },
  ],
  variable: "--font-nastaliq", display: "swap", preload: false,
});

export const fontVariables = `${inter.variable} ${interTight.variable} ${devanagari.variable} ${nastaliq.variable}`;
