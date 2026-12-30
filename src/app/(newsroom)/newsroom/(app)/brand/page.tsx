import Image from "next/image";
import { PageTitle, StatusBadge } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";

const COLORS = [
  { name: "Electric Red", token: "red", hex: "#FF3030", use: "Brand mark, primary buttons, breaking labels, links on hover", text: "white", ratio: "3.7:1 with white — use for large/bold text and buttons only" },
  { name: "Red Dark", token: "red-dark", hex: "#D81F1F", use: "Button hover, red text links on white", text: "white", ratio: "5.1:1 with white — passes AA for body text" },
  { name: "Jet Black", token: "ink", hex: "#101010", use: "Headlines, navigation bar, body text", text: "white", ratio: "19:1 with white" },
  { name: "White", token: "paper", hex: "#FFFFFF", use: "Page background", text: "ink", ratio: "—" },
  { name: "Soft Neutral", token: "soft", hex: "#F5F4F2", use: "Section backgrounds, empty states, newsroom background", text: "ink", ratio: "17:1 with ink" },
  { name: "Line", token: "line", hex: "#E6E3DF", use: "Dividers, card borders", text: "ink", ratio: "—" },
  { name: "Muted", token: "muted", hex: "#6B6762", use: "Timestamps, captions, secondary text", text: "white", ratio: "5.6:1 on white — passes AA" },
];

export default async function Brand() {
  await requireNewsroom();
  const card = "rounded-lg bg-white p-6 shadow-sm";
  return (
    <>
      <PageTitle>SLASH brand system</PageTitle>
      <p className="mb-8 max-w-3xl text-gray-600">The shared visual language for the website, newsroom, social graphics and print. Every colour and style below is a token in the code (<code>src/app/globals.css</code>), so changing it here changes it everywhere.</p>

      <div className="space-y-8">
        <section className={card}>
          <h2 className="slash-title mb-5">Logo</h2>
          <div className="grid gap-6 md:grid-cols-3">
            <div className="flex h-40 items-center justify-center rounded border bg-white p-6"><Image src="/slash-logo.png" alt="SLASH logo on white" width={640} height={224} className="h-16 w-auto" /></div>
            <div className="flex h-40 items-center justify-center rounded bg-ink p-6"><div className="rounded bg-white p-3"><Image src="/slash-logo.png" alt="SLASH logo on a white plate over black" width={640} height={224} className="h-12 w-auto" /></div></div>
            <div className="flex h-40 items-center justify-center rounded bg-soft p-6"><Image src="/icon-512.png" alt="SLASH S mark" width={512} height={512} className="size-24" /></div>
          </div>
          <ul className="mt-4 list-disc space-y-1 ps-5 text-sm text-gray-700">
            <li>Use the full logo with tagline at 120 px wide or more; below that use the S mark (app icon, favicon, social avatar).</li>
            <li>On dark or photo backgrounds, place the logo on a white plate. Never recolour, stretch, rotate or add effects.</li>
            <li>Keep clear space around the logo at least the height of the forward slash.</li>
          </ul>
        </section>

        <section className={card}>
          <h2 className="slash-title mb-5">Colour</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {COLORS.map((c) => (
              <div key={c.token} className="overflow-hidden rounded border">
                <div className="flex h-24 items-end p-3 font-bold" style={{ background: c.hex, color: c.text === "white" ? "#fff" : "#101010" }}>{c.name}</div>
                <div className="space-y-1 p-3 text-xs">
                  <p className="font-mono font-bold">{c.hex} · <span className="text-gray-500">bg-{c.token} / text-{c.token}</span></p>
                  <p className="text-gray-700">{c.use}</p>
                  <p className="text-gray-500">Contrast: {c.ratio}</p>
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 text-sm text-gray-600">Ratio of use: mostly white and black, with red as the accent. Red is for one thing per screen: the most important action or the breaking-news signal.</p>
        </section>

        <section className={card}>
          <h2 className="slash-title mb-5">Typography</h2>
          <div className="space-y-6">
            <div>
              <p className="text-xs font-bold uppercase text-gray-500">Display — Inter Tight + Noto Sans Devanagari, 800</p>
              <p className="font-[family-name:var(--font-display)] text-4xl font-extrabold leading-tight">Many Languages. One Voice.</p>
              <p className="font-[family-name:var(--font-display)] text-4xl font-extrabold leading-tight">भाषाएँ अनेक, आवाज़ एक।</p>
            </div>
            <div>
              <p className="text-xs font-bold uppercase text-gray-500">Body — Inter + Noto Sans Devanagari, 400, 1.8 line height</p>
              <p className="prose-news max-w-2xl">बेतिया स्टेशन रोड पर मरम्मत का काम शुरू हो गया है। Repair work on Bettiah Station Road has begun and is expected to finish in three weeks.</p>
            </div>
            <div dir="rtl" lang="ur" className="font-[family-name:var(--font-urdu)]">
              <p className="text-xs font-bold uppercase text-gray-500" dir="ltr">Urdu — Noto Nastaliq Urdu, right-to-left</p>
              <p className="text-2xl leading-loose">زبانیں کئی، آواز ایک۔</p>
            </div>
            <table className="w-full max-w-2xl text-sm">
              <thead className="text-left text-xs uppercase text-gray-500"><tr><th className="py-1">Style</th><th>Size (mobile → desktop)</th><th>Weight</th></tr></thead>
              <tbody className="divide-y">
                <tr><td className="py-2 font-bold">Article headline</td><td>30 → 48 px</td><td>800</td></tr>
                <tr><td className="py-2 font-bold">Lead story</td><td>24 → 36 px</td><td>800</td></tr>
                <tr><td className="py-2 font-bold">Card headline</td><td>18 px</td><td>700</td></tr>
                <tr><td className="py-2 font-bold">Section title</td><td>18 px, uppercase, red slash</td><td>800</td></tr>
                <tr><td className="py-2 font-bold">Body</td><td>16 → 20 px (reader adjustable)</td><td>400</td></tr>
                <tr><td className="py-2 font-bold">Meta / caption</td><td>12–14 px, muted</td><td>400</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className={card}>
          <h2 className="slash-title mb-5">The forward slash</h2>
          <p className="mb-4 text-sm text-gray-700">The slash is SLASH&apos;s signature. It introduces every section title, labels breaking news and marks newsroom pages. Use it as a divider, never as decoration on its own.</p>
          <div className="space-y-4 rounded bg-soft p-5">
            <h3 className="slash-title">ताज़ा ख़बरें</h3>
            <div className="flex items-stretch overflow-hidden rounded border bg-white text-sm"><span className="flex items-center bg-red px-3 font-black uppercase text-white">/ Breaking</span><span className="px-3 py-2 font-semibold">Headline runs here in the ticker</span></div>
          </div>
        </section>

        <section className={card}>
          <h2 className="slash-title mb-5">Components</h2>
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-3">
              <button className="min-h-11 rounded-full bg-red px-6 font-bold text-white hover:bg-red-dark">Primary action</button>
              <button className="min-h-11 rounded-full bg-ink px-6 font-bold text-white hover:bg-red">Secondary</button>
              <button className="min-h-11 rounded-full border-2 border-ink px-6 font-bold hover:border-red hover:text-red">Outline</button>
              <button className="min-h-11 rounded-full border-2 border-red px-6 font-bold text-red hover:bg-red hover:text-white">Destructive</button>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase">
              <span className="bg-red px-1.5 py-0.5 text-white">Breaking</span>
              <span className="border border-muted px-1.5 py-0.5 text-muted">Sponsored</span>
              <span className="text-red">Category</span>
              <span className="inline-block rounded-full border-2 border-ink px-3 py-1 normal-case">District chip</span>
            </div>
            <div className="flex flex-wrap gap-2">{["draft", "submitted", "in_review", "changes_requested", "approved", "scheduled", "published", "unpublished", "archived"].map((s) => <StatusBadge key={s} status={s} />)}</div>
            <div className="grid max-w-xl gap-3">
              <label className="block text-sm font-semibold">Text field<input placeholder="Type here" className="mt-1 w-full rounded border-2 border-gray-200 px-3 py-2.5 outline-none focus:border-red" /></label>
              <input type="search" placeholder="Search news…" className="w-full rounded-full border-2 border-ink px-4 py-2 text-sm outline-none focus:border-red" />
            </div>
          </div>
        </section>

        <section className={card}>
          <h2 className="slash-title mb-5">Rules for every screen</h2>
          <ul className="grid gap-2 text-sm text-gray-700 md:grid-cols-2">
            <li>✓ Touch targets at least 44 px; bottom navigation on phones</li>
            <li>✓ Text contrast at least 4.5:1 (WCAG 2.2 AA); red text only in bold or large sizes</li>
            <li>✓ Visible red focus ring for keyboard users</li>
            <li>✓ Motion respects “reduce motion” settings</li>
            <li>✓ Sponsored content always labelled</li>
            <li>✓ Every image has alt text, caption and credit</li>
            <li>✓ Urdu pages mirror the layout (right-to-left)</li>
            <li>✓ Regional languages are written natively, not translated word-for-word from Hindi</li>
          </ul>
        </section>
      </div>
    </>
  );
}
