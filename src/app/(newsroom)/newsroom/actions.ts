"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/env";

export type FormState = { error?: string; ok?: string } | undefined;

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const db = await serverClient();
  const { error } = await db.auth.signInWithPassword({ email: String(form.get("email")), password: String(form.get("password")) });
  if (error) return { error: error.message };
  const next = String(form.get("next") ?? "");
  redirect(next.startsWith("/") && !next.startsWith("//") ? next : "/newsroom");
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password"));
  if (password.length < 10) return { error: "Use at least 10 characters for your password." };
  const db = await serverClient();
  const advertiser = form.get("portal") === "advertiser";
  const { error } = await db.auth.signUp({
    email: String(form.get("email")), password,
    options: { data: { full_name: String(form.get("full_name") ?? "") },
      emailRedirectTo: `${SITE_URL}/newsroom/auth/callback${advertiser ? "?next=/advertiser/signup" : ""}` },
  });
  if (error) return { error: error.message };
  if (advertiser) return { ok: "Account created. Confirm your email, then sign in here to add your business details." };
  return { ok: "Account created. Confirm your email, sign in, and fill in your reporter application. Our verification desk will review it." };
}

export async function signOut() {
  const db = await serverClient();
  await db.auth.signOut();
  revalidatePath("/newsroom", "layout");
  redirect("/newsroom/login");
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const db = await serverClient();
  await db.auth.resetPasswordForEmail(String(form.get("email") ?? "").trim(), {
    redirectTo: `${SITE_URL}/newsroom/auth/callback?next=/newsroom/reset`,
  });
  // Same answer whether or not the account exists (no account enumeration)
  return { ok: "If an account exists for that email, a reset link is on its way. Check your inbox and spam folder." };
}

export async function signOutEverywhere() {
  const db = await serverClient();
  await db.auth.signOut({ scope: "global" });
  revalidatePath("/newsroom", "layout");
  redirect("/newsroom/login?signedout=all");
}

export async function updateMyProfile(_: FormState, form: FormData): Promise<FormState> {
  const db = await serverClient();
  const { data } = await db.auth.getClaims();
  if (!data?.claims?.sub) return { error: "Please sign in again." };
  const clean = (k: string, max: number) => String(form.get(k) ?? "").trim().slice(0, max) || null;
  const { error } = await db.from("profiles").update({
    full_name: clean("full_name", 120), display_name: clean("display_name", 120),
    phone: clean("phone", 20), bio: clean("bio", 1000),
  }).eq("id", data.claims.sub);
  if (error) return { error: error.message };
  revalidatePath("/newsroom", "layout");
  return { ok: "Profile saved." };
}
