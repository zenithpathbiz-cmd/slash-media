import { ArticleEditor } from "@/components/newsroom/ArticleEditor";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { canPublish } from "@/lib/roles";
import { editorOptions } from "../editor-data";

export default async function NewArticle() {
  const { db, profile, uid, permissions } = await requireNewsroom("articles.create");
  const opts = await editorOptions(db, profile);
  return (
    <>
      <PageTitle>New story</PageTitle>
      <ArticleEditor uid={uid} readOnly={false} canFeature={canPublish(permissions)} {...opts} article={{
        headline: "", subheadline: null, summary: null, body: "", slug: "", language_code: opts.languages[0]?.value ?? "hi",
        article_type: "news", category_id: null, location_id: profile.district_ids[0] ?? null, byline: null, cover_image_url: null,
        cover_caption: null, cover_credit: null, source_attribution: null, seo_title: null, seo_description: null, tags: [],
        is_breaking: false, is_featured: false,
      }} />
    </>
  );
}
