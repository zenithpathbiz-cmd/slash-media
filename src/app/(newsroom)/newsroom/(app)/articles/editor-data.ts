import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Profile } from "@/lib/auth";

/** Options for the editor dropdowns, limited to the user's language scope. */
export async function editorOptions(db: SupabaseClient, profile: Profile) {
  const [{ data: langs }, { data: cats }, { data: dists }] = await Promise.all([
    db.from("languages").select("code,name,native_name").eq("is_active", true).order("sort_order"),
    db.from("categories").select("id,names").order("sort_order"),
    db.from("geographic_locations").select("id,names").eq("level", "district").order("sort_order"),
  ]);
  const scope = profile.languages;
  return {
    languages: (langs ?? []).filter((l) => !scope.length || scope.includes(l.code)).map((l) => ({ value: l.code, label: `${l.native_name} (${l.name})` })),
    categories: (cats ?? []).map((c) => ({ value: c.id, label: `${c.names.hi ?? ""} / ${c.names.en ?? ""}` })),
    districts: (dists ?? []).map((d) => ({ value: d.id, label: `${d.names.hi ?? ""} / ${d.names.en ?? ""}` })),
  };
}
