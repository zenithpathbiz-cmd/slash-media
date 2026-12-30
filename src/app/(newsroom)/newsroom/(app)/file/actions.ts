"use server";
import { z } from "zod";
import { requireNewsroom } from "@/lib/auth";
import { slugify } from "@/lib/slug";

const Media = z.object({ url: z.string().url().startsWith("https://"), kind: z.enum(["image", "video", "audio"]), caption: z.string().max(300).default("") });
const Source = z.object({ name: z.string().trim().min(1).max(200), source_type: z.string().default("person"), contact: z.string().max(200).default(""), is_confidential: z.boolean().default(false) });
const Draft = z.object({
  headline: z.string().trim().min(5, "Write a headline (5+ characters)").max(300),
  body: z.string().trim().min(20, "Write at least a few lines of the story").max(100000),
  language_code: z.string().min(2).max(10),
  location_id: z.string().uuid().nullable().optional(),
  place: z.string().max(200).default(""),
  assignment_id: z.string().uuid().nullable().optional(),
  urgent: z.boolean().default(false),
  media: z.array(Media).max(30).default([]),
  sources: z.array(Source).max(20).default([]),
});
export type FieldDraft = z.input<typeof Draft>;

const esc = (s: string) => s.replace(/[|{}\n]/g, " ").trim();

export async function fileStory(input: FieldDraft): Promise<{ id?: string; error?: string }> {
  const { db } = await requireNewsroom("articles.create");
  const parsed = Draft.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the form" };
  const d = parsed.data;
  const blocks = d.media.map((m) => m.kind === "image" ? `{{image ${m.url} | ${esc(m.caption)}}}` : `{{${m.kind} ${m.url}}}`);
  const firstImage = d.media.find((m) => m.kind === "image");
  const dateline = d.place.trim() ? `**${esc(d.place)}:** ` : "";
  const { data: art, error } = await db.from("articles").insert({
    language_code: d.language_code, headline: d.headline,
    slug: `${slugify(d.headline).slice(0, 110)}-${Math.random().toString(36).slice(2, 6)}`,
    body: [dateline + d.body, ...blocks].join("\n\n"),
    location_id: d.location_id || null, priority: d.urgent ? "urgent" : "normal",
    cover_image_url: firstImage?.url ?? null, cover_caption: firstImage?.caption || null,
  }).select("id").single();
  if (error || !art) return { error: error?.message ?? "Could not save the story" };
  if (d.sources.length) {
    await db.from("article_sources").insert(d.sources.map((s) => ({ article_id: art.id, name: s.name, source_type: s.source_type, contact: s.contact || null, is_confidential: s.is_confidential })));
  }
  const { error: e2 } = await db.rpc("change_article_status", { p_article: art.id, p_status: "submitted", p_note: d.urgent ? "URGENT — filed from the field" : "Filed from the field" });
  if (d.assignment_id) await db.from("editorial_assignments").update({ article_id: art.id, status: "filed" }).eq("id", d.assignment_id);
  if (e2) return { id: art.id, error: `Saved as a draft but not submitted: ${e2.message}` };
  return { id: art.id };
}
