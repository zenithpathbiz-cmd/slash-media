import Link from "next/link";
import { getDistricts } from "@/lib/data";
import { localName, t } from "@/lib/i18n";

export const revalidate = 3600;

export default async function Districts({ params }: { params: Promise<{ lang: string }> }) {
  const { lang } = await params;
  const districts = await getDistricts();
  return (
    <section>
      <h1 className="slash-title mb-6 text-3xl">{t(lang).allDistricts}</h1>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {districts.map((x) => (
          <li key={x.id}><Link href={`/${lang}/district/${x.slug}`} className="flex min-h-14 items-center rounded border-2 border-ink px-4 font-bold hover:border-red hover:bg-red hover:text-white">{localName(x.names, lang)}</Link></li>
        ))}
      </ul>
    </section>
  );
}
