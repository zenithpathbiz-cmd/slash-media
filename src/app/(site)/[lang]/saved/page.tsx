import type { Metadata } from "next";
import { SavedList } from "@/components/site/SaveButton";
import { t } from "@/lib/i18n";

export const metadata: Metadata = { title: "Saved", robots: { index: false } };

export default async function Saved({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const d = t(lang);
  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="slash-title mb-6 text-3xl">{d.saved}</h1>
      <SavedList empty={d.noSaved} />
    </section>
  );
}
