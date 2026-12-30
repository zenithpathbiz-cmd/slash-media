import type { Metadata } from "next";
import { TipForm } from "@/components/site/TipForm";
import { getDistricts } from "@/lib/data";
import { localName, t } from "@/lib/i18n";

export const metadata: Metadata = { title: "Send a news tip" };
export const revalidate = 3600;

export default async function TipPage({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const d = t(lang);
  const districts = (await getDistricts()).map((x) => ({ id: x.id, name: localName(x.names, lang) }));
  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="slash-title mb-3 text-3xl">{d.tipTitle}</h1>
      <p className="mb-8 text-muted">{d.tipIntro}</p>
      <TipForm d={d} lang={lang} districts={districts} />
    </section>
  );
}
