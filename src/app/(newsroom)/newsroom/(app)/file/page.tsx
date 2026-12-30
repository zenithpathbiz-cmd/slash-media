import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
import { LANGUAGE_NAMES } from "@/lib/reporters";
import { FieldFile } from "./FieldFile";

export const metadata = { title: "File from the field · SLASH" };

export default async function FilePage() {
  const { db, uid, profile } = await requireNewsroom("articles.create");
  const [{ data: districts }, { data: assignments }] = await Promise.all([
    db.from("geographic_locations").select("id,names").eq("level", "district").eq("is_active", true).order("sort_order").order("slug"),
    db.from("editorial_assignments").select("id,title").eq("assigned_to", uid).in("status", ["open", "accepted", "in_progress"]).order("deadline", { nullsFirst: false }).limit(30),
  ]);
  const langs = (profile.languages.length ? profile.languages : Object.keys(LANGUAGE_NAMES)).map((c) => ({ id: c, name: LANGUAGE_NAMES[c] ?? c }));
  return (
    <>
      <PageTitle>File from the field</PageTitle>
      <FieldFile uid={uid} languages={langs} defaultDistrict={profile.district_ids[0] ?? ""}
        districts={(districts ?? []).map((d) => ({ id: d.id as string, name: (d.names as Record<string, string>).hi ?? "" }))}
        assignments={(assignments ?? []).map((a) => ({ id: a.id as string, name: a.title as string }))} />
    </>
  );
}
