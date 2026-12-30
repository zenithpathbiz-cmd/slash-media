import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { SectionManager } from "@/components/newsroom/SectionManager";
import { requireNewsroom } from "@/lib/auth";
import { copySharedTo, resetToShared } from "./actions";

export default async function Homepage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang = "" } = await searchParams;
  const { db } = await requireNewsroom("homepage.manage");
  const [{ data: langs }, { data: cats }, { data: dists }, { data: verticals }, { data: rows }] = await Promise.all([
    db.from("languages").select("code,native_name").order("sort_order"),
    db.from("categories").select("slug,names").order("sort_order"),
    db.from("geographic_locations").select("slug,names").eq("level", "district").order("sort_order"),
    db.from("verticals").select("slug,names").order("sort_order"),
    lang ? db.from("homepage_sections").select("*").eq("language_code", lang).order("position")
         : db.from("homepage_sections").select("*").is("language_code", null).order("position"),
  ]);
  const usesShared = !!lang && !(rows ?? []).length;
  return (
    <>
      <PageTitle action={lang && <Link href={`/${lang}`} target="_blank" className="text-sm font-bold text-red underline">View homepage ↗</Link>}>Homepage builder</PageTitle>
      <nav className="mb-4 flex flex-wrap gap-2 text-sm">
        <Link href="?" className={`rounded-full px-4 py-1.5 font-bold ${!lang ? "bg-ink text-white" : "bg-white"}`}>All editions (shared)</Link>
        {(langs ?? []).map((l) => <Link key={l.code} href={`?lang=${l.code}`} className={`rounded-full px-4 py-1.5 font-bold ${lang === l.code ? "bg-ink text-white" : "bg-white"}`}>{l.native_name}</Link>)}
      </nav>
      {usesShared ? (
        <div className="rounded-lg bg-white p-6 shadow-sm">
          <p>This edition uses the <strong>shared layout</strong>. Give it its own layout to add, remove or reorder sections only here.</p>
          <form action={copySharedTo.bind(null, lang)}><button className="mt-4 rounded-full bg-red px-5 py-2.5 font-bold text-white">Create a layout for this edition</button></form>
        </div>
      ) : (
        <>
          <p className="mb-4 text-sm text-gray-600">Drag sections (or use ↑ ↓) to change their order on the homepage. Changes go live within a minute. Lead stories are not repeated in the sections below them.</p>
          <SectionManager key={lang || "shared"} lang={lang} sections={rows ?? []}
            options={{
              category: (cats ?? []).map((c) => ({ value: c.slug, label: `${c.names.hi ?? ""} / ${c.names.en ?? c.slug}` })),
              location: (dists ?? []).map((d) => ({ value: d.slug, label: `${d.names.hi ?? ""} / ${d.names.en ?? d.slug}` })),
              vertical: (verticals ?? []).map((v) => ({ value: v.slug, label: v.names.en ?? v.slug })),
            }} />
          {lang && <form action={resetToShared.bind(null, lang)} className="mt-6"><button className="text-sm text-red underline">Delete this edition&apos;s layout and use the shared one</button></form>}
        </>
      )}
    </>
  );
}
