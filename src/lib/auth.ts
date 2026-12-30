import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { serverClient } from "./supabase/server";
import { isSupabaseConfigured } from "./env";

export type Profile = {
  id: string; email: string | null; full_name: string | null; display_name: string | null; phone: string | null; bio: string | null;
  role: string; languages: string[]; district_ids: string[]; is_active: boolean; reporter_code: string | null;
};

export type Session = Awaited<ReturnType<typeof loadSession>>;

async function loadSession() {
  const db = await serverClient();
  const { data } = await db.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const aal = (data.claims.aal as string | undefined) ?? "aal1";
  const [{ data: profile }, { data: perms }] = await Promise.all([
    db.from("profiles").select("id,email,full_name,display_name,phone,bio,role,languages,district_ids,is_active,reporter_code").eq("id", uid).maybeSingle(),
    db.rpc("my_permissions"),
  ]);
  let requiresMfa = false;
  let roleName: string = profile?.role ?? "reader";
  if (profile) {
    const { data: role } = await db.from("roles").select("name,requires_mfa").eq("code", profile.role).maybeSingle();
    requiresMfa = !!role?.requires_mfa;
    roleName = role?.name ?? profile.role;
  }
  const permissions = new Set(((perms ?? []) as { permission_code: string }[]).map((p) => p.permission_code));
  return { uid, db, aal, profile: profile as Profile | null, permissions, requiresMfa, roleName };
}

export const getSession = cache(async () => (isSupabaseConfigured ? loadSession() : null));

/** Signed in at all (used by the security pages that must work before MFA). */
export async function requireSignedIn() {
  const s = await getSession();
  if (!s) redirect("/newsroom/login");
  return s;
}

/** Newsroom pages: signed in, active, MFA satisfied for privileged roles, holding newsroom access. */
export async function requireNewsroom(permission?: string) {
  const s = await requireSignedIn();
  if (!s.profile || !s.profile.is_active) redirect("/newsroom/login?pending=1");
  if (s.requiresMfa && s.aal !== "aal2") {
    const { data } = await s.db.auth.mfa.listFactors();
    const verified = (data?.totp ?? []).some((f) => f.status === "verified");
    redirect(verified ? "/newsroom/security/verify" : "/newsroom/security?setup=1");
  }
  if (!s.permissions.has("newsroom.access")) redirect(s.permissions.has("advertiser.portal") ? "/advertiser" : "/newsroom/apply");
  if (permission && !s.permissions.has(permission)) redirect("/newsroom?denied=1");
  return { ...s, profile: s.profile };
}
