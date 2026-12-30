import { notFound } from "next/navigation";
import { StoryBody } from "@/components/site/StoryBody";
import { FactCheckCard, Gallery, VideoEmbed } from "@/components/site/StoryParts";
import { requireNewsroom } from "@/lib/auth";
import { t } from "@/lib/i18n";

export const metadata = { robots: { index: false, follow: false } };

export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { db } = await requireNewsroom();
  const { data: a } = await db.from("articles").select("*").eq("id", id).maybeSingle();
  if (!a) notFound();
  const d = t(a.language_code);
  return (
    <div className="mx-auto max-w-3xl rounded-lg bg-white p-6 shadow-sm" dir={a.language_code === "ur" ? "rtl" : "ltr"} lang={a.language_code}>
      <p className="mb-4 rounded bg-amber-100 p-2 text-center text-sm font-bold text-amber-900" dir="ltr">PREVIEW · status: {a.status} · not visible to readers until published</p>
      {a.is_sponsored && <p className="mb-3 inline-block border-2 border-ink px-2 py-0.5 text-xs font-black uppercase">{d.sponsored}</p>}
      <h1 className="font-[family-name:var(--font-display)] text-3xl font-extrabold leading-tight md:text-5xl">{a.headline}</h1>
      {a.subheadline && <p className="mt-3 text-xl text-muted">{a.subheadline}</p>}
      {a.byline && <p className="mt-4 font-bold">{a.byline}</p>}
      {a.cover_image_url && (
        <figure className="my-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={a.cover_image_url} alt={a.cover_caption ?? ""} className="w-full rounded" />
          {(a.cover_caption || a.cover_credit) && <figcaption className="mt-2 text-sm text-muted">{a.cover_caption} {a.cover_credit && `— ${a.cover_credit}`}</figcaption>}
        </figure>
      )}
      {a.article_type === "opinion" && <p className="my-4 rounded bg-soft p-3 text-sm italic text-muted">{d.opinionNote}</p>}
      {a.video_url && <VideoEmbed url={a.video_url} title={a.headline} />}
      {a.summary && <p className="my-6 border-s-4 border-red ps-4 text-lg font-semibold">{a.summary}</p>}
      {a.article_type === "fact_check" && a.fact_check && <FactCheckCard fc={a.fact_check} d={d} />}
      <StoryBody body={a.body} />
      {a.gallery?.length > 0 && <Gallery items={a.gallery} label={d.gallery} />}
      {a.source_attribution && <p className="mt-6 text-sm text-muted"><strong>{d.source}:</strong> {a.source_attribution}</p>}
    </div>
  );
}
