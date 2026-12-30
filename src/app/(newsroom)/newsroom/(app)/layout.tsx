import { Shell } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
export const dynamic = "force-dynamic";

export default async function NewsroomLayout({ children }: { children: React.ReactNode }) {
  const { db, uid, profile, permissions, roleName } = await requireNewsroom();
  const { count } = await db.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", uid).eq("is_read", false);
  return <Shell profile={profile} perms={permissions} roleName={roleName} unread={count ?? 0}>{children}</Shell>;
}
