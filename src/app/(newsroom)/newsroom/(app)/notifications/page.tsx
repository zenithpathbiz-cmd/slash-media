import Link from "next/link";
import { revalidatePath } from "next/cache";
import { PageTitle } from "@/components/newsroom/Shell";
import { requireNewsroom } from "@/lib/auth";

async function markAllRead() {
  "use server";
  const { db, uid } = await requireNewsroom();
  await db.from("notifications").update({ is_read: true }).eq("user_id", uid).eq("is_read", false);
  revalidatePath("/newsroom", "layout");
}

export default async function Notifications() {
  const { db, uid } = await requireNewsroom();
  const { data } = await db.from("notifications").select("*").eq("user_id", uid).order("created_at", { ascending: false }).limit(100);
  return (
    <>
      <PageTitle action={<form action={markAllRead}><button className="rounded-full bg-ink px-4 py-2 text-sm font-bold text-white hover:bg-red">Mark all read</button></form>}>Notifications</PageTitle>
      <ul className="space-y-2">
        {(data ?? []).map((n) => (
          <li key={n.id} className={`rounded-lg bg-white p-4 shadow-sm ${n.is_read ? "opacity-70" : "border-s-4 border-red"}`}>
            <Link href={n.link ?? "#"} className="block">
              <p className="font-bold">{n.title}</p>
              {n.body && <p className="text-sm text-gray-600">{n.body}</p>}
              <p className="mt-1 text-xs text-gray-400">{new Date(n.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })}</p>
            </Link>
          </li>
        ))}
        {!data?.length && <li className="rounded-lg bg-white p-8 text-center text-gray-500">You&apos;re all caught up.</li>}
      </ul>
    </>
  );
}
