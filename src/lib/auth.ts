import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { serverClient } from "./supabase/server";
import { isSupabaseConfigured } from "./env";
import { isNewsroom } from "./roles";

export type Profile = {
  id: string; email: string | null; full_name: string | null; display_name: string | null;
  role: string; languages: string[]; district_ids: string[]; is_active: boolean; reporter_code: string | null;
};

export const getSession = cache(async () => {
  if (!isSupabaseConfigured) return null;
  const db = await serverClient();
  const { data } = await db.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const { data: profile } = await db.from("profiles")
    .select("id,email,full_name,display_name,role,languages,district_ids,is_active,reporter_code").eq("id", uid).maybeSingle();
  return { uid, profile: profile as Profile | null, db };
});

/** For newsroom pages: signed in and holding a newsroom role, else redirect. */
export async function requireNewsroom() {
  const s = await getSession();
  if (!s) redirect("/newsroom/login");
  if (!s.profile || !s.profile.is_active || !isNewsroom(s.profile.role)) redirect("/newsroom/login?pending=1");
  return { ...s, profile: s.profile };
}
