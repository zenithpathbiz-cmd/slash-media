import Link from "next/link";
import { getVerticals } from "@/lib/data";
import { localName, t } from "@/lib/i18n";

export const revalidate = 3600;

export default async function Verticals({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const verticals = await getVerticals();
  return (
    <section>
      <h1 className="slash-title mb-6 text-3xl">{t(lang).verticals}</h1>
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {verticals.map((v) => (
          <li key={v.slug}><Link href={`/${lang}/v/${v.slug}`} className="block h-full rounded border-2 border-ink p-5 hover:border-red hover:bg-red hover:text-white">
            <p className="text-xl font-black">/ {localName(v.names, lang)}</p><p className="mt-1 text-sm opacity-80">{localName(v.description, lang)}</p>
          </Link></li>
        ))}
      </ul>
    </section>
  );
}
