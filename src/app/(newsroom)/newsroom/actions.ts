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
  redirect("/newsroom");
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const password = String(form.get("password"));
  if (password.length < 10) return { error: "Use at least 10 characters for your password." };
  const db = await serverClient();
  const { error } = await db.auth.signUp({
    email: String(form.get("email")), password,
    options: { data: { full_name: String(form.get("full_name") ?? "") }, emailRedirectTo: `${SITE_URL}/newsroom/auth/callback` },
  });
  if (error) return { error: error.message };
  return { ok: "Account created. Confirm your email, then ask your editor to grant newsroom access." };
}

export async function signOut() {
  const db = await serverClient();
  await db.auth.signOut();
  revalidatePath("/newsroom", "layout");
  redirect("/newsroom/login");
}
