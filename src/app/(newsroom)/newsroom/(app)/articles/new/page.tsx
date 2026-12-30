import { ArticleEditor } from "@/components/newsroom/ArticleEditor";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { canPublish } from "@/lib/roles";
import { editorOptions } from "../editor-data";
import { TEMPLATES } from "@/lib/templates";
import Link from "next/link";

export default async function NewArticle({ searchParams }: { searchParams: Promise<{ template?: string }> }) {
  const { template = "news" } = await searchParams;
  const tpl = TEMPLATES[template] ?? TEMPLATES.news;
  const { db, profile, uid, permissions } = await requireNewsroom("articles.create");
  const opts = await editorOptions(db, profile);
  return (
    <>
      <PageTitle>New story</PageTitle>
      <nav className="-mt-2 mb-4 flex flex-wrap gap-2 text-sm" aria-label="Story template">
        <span className="py-1 font-bold">Template:</span>
        {Object.entries(TEMPLATES).map(([k, v]) => <Link key={k} href={`?template=${k}`} className={`rounded-full px-3 py-1 font-semibold ${tpl === v ? "bg-ink text-white" : "bg-white"}`}>{v.label}</Link>)}
      </nav>
      <ArticleEditor key={template} uid={uid} readOnly={false} canFeature={canPublish(permissions)} {...opts} article={{
        headline: "", subheadline: null, summary: null, body: tpl.body, slug: "", language_code: opts.languages[0]?.value ?? "hi",
        article_type: tpl.type, priority: tpl.type === "breaking" ? "urgent" : "normal", category_id: null, location_id: profile.district_ids[0] ?? null, byline: null, cover_image_url: null,
        cover_caption: null, cover_credit: null, source_attribution: null, seo_title: null, seo_description: null, tags: [],
        is_breaking: false, is_featured: false,
      }} />
    </>
  );
}
