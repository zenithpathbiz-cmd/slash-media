import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "@/lib/auth";

/** Options for the editor dropdowns, limited to the user's language scope. */
export async function editorOptions(db: SupabaseClient, profile: Profile) {
  const [{ data: langs }, { data: cats }, { data: dists }] = await Promise.all([
    db.from("languages").select("code,name,native_name").eq("is_active", true).order("sort_order"),
    db.from("categories").select("id,names").order("sort_order"),
    db.from("geographic_locations").select("id,names,level,parent_id").order("sort_order").limit(5000),
  ]);
  const scope = profile.languages;
  return {
    languages: (langs ?? []).filter((l) => !scope.length || scope.includes(l.code)).map((l) => ({ value: l.code, label: `${l.native_name} (${l.name})` })),
    categories: (cats ?? []).map((c) => ({ value: c.id, label: `${c.names.hi ?? ""} / ${c.names.en ?? ""}` })),
    districts: (dists ?? []).filter((d) => d.level === "district").map((d) => ({ value: d.id, label: `${d.names.hi ?? ""} / ${d.names.en ?? ""}` })),
    places: subPlaces(dists ?? []),
  };
}

type Loc = { id: string; names: Record<string, string>; level: string; parent_id: string | null };
/** Sub-district places (subdivision → village) with their district, for the editor's second location picker. */
function subPlaces(all: Loc[]) {
  const byId = new Map(all.map((l) => [l.id, l]));
  const districtOf = (l: Loc): string | null => {
    let cur: Loc | undefined = l;
    while (cur && cur.level !== "district") cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    return cur?.id ?? null;
  };
  return all.filter((l) => ["subdivision", "block", "panchayat", "village"].includes(l.level)).map((l) => ({
    value: l.id, districtId: districtOf(l), label: `${l.names.hi ?? ""} / ${l.names.en ?? ""} (${l.level})`,
  }));
}
