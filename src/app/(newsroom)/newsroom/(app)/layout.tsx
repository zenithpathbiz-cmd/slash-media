import { Shell } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";
export const dynamic = "force-dynamic";

export default async function NewsroomLayout({ children }: { children: React.ReactNode }) {
  const { profile, permissions, roleName } = await requireNewsroom();
  return <Shell profile={profile} perms={permissions} roleName={roleName}>{children}</Shell>;
}
