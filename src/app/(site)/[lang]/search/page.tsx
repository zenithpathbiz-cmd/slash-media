import type { Metadata } from "next";
import Link from "next/link";
import { articlePath, searchArticles } from "@/lib/data";
import { formatDate, t } from "@/lib/i18n";

export const metadata: Metadata = { title: "Search", robots: { index: false } };

export default async function SearchPage({ params, searchParams }: { params: Promise<{ lang: string }>; searchParams: Promise<{ q?: string; all?: string }> }) {
  const { lang } = await params;
  const { q = "", all } = await searchParams;
  const d = t(lang);
  const results = q ? await searchArticles(q, all ? null : lang) : [];
  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="slash-title mb-6 text-3xl">{d.search}</h1>
      <form className="flex gap-2" role="search">
        <input name="q" type="search" defaultValue={q} autoFocus placeholder={d.searchPlaceholder} aria-label={d.search}
          className="flex-1 rounded-full border-2 border-ink px-5 py-3 outline-none focus:border-red" />
        <button className="rounded-full bg-red px-6 font-bold text-white">{d.search}</button>
      </form>
      {q && (
        <div className="mt-6">
          <p className="text-sm text-muted">{d.results}: {results.length} · <Link href={`?q=${encodeURIComponent(q)}${all ? "" : "&all=1"}`} className="underline">{all ? "This edition only" : "Search all languages"}</Link></p>
          {results.length === 0 ? <p className="mt-6">{d.noResults}</p> : (
            <ul className="mt-4 divide-y divide-line">
              {results.map((r) => (
                <li key={r.id} className="py-4">
                  <Link href={articlePath(r)} className="group">
                    <h2 className="text-lg font-bold group-hover:text-red">{r.headline}</h2>
                    {r.summary && <p className="mt-1 text-muted">{r.summary}</p>}
                    <p className="mt-1 text-xs text-muted">{r.language_code.toUpperCase()} · {formatDate(r.published_at, lang)}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
