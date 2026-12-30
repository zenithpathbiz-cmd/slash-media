import Image from "next/image";
import Link from "next/link";
import type { Profile } from "@/lib/auth";
import type { Perms } from "@/lib/roles";
import { signOut } from "@/app/(newsroom)/newsroom/actions";

export function Shell({ profile, perms, roleName, unread = 0, children }: { profile: Profile; perms: Perms; roleName: string; unread?: number; children: React.ReactNode }) {
  const nav: [string, string, boolean][] = [
    ["/newsroom", "Dashboard", true],
    ["/newsroom/notifications", unread ? `Notifications (${unread})` : "Notifications", true],
    ["/newsroom/articles", "Articles", true],
    ["/newsroom/articles/new", "+ New story", perms.has("articles.create")],
    ["/newsroom/file", "📱 File from field", perms.has("articles.create")],
    ["/newsroom/ai", "AI Desk", perms.has("ai.use")],
    ["/newsroom/review", "Review queue", perms.has("articles.review")],
    ["/newsroom/assignments", "Assignments", true],
    ["/newsroom/calendar", "Calendar", true],
    ["/newsroom/translations", "Translations", perms.has("articles.view_all")],
    ["/newsroom/media", "Media library", perms.has("media.upload") || perms.has("articles.view_all")],
    ["/newsroom/tips", "News tips", true],
    ["/newsroom/reporters", "Reporter network", perms.has("reporters.manage")],
    ["/newsroom/payments", "Payments", true],
    ["/newsroom/crm", "CRM", perms.has("crm.manage")],
    ["/newsroom/ads", "Advertising", perms.has("ads.manage")],
    ["/newsroom/finance", "Finance", perms.has("finance.view")],
    ["/newsroom/id-card", "My ID card", true],
    ["/newsroom/homepage", "Homepage builder", perms.has("homepage.manage")],
    ["/newsroom/analytics", "Analytics", perms.has("analytics.view")],
    ["/newsroom/subscribers", "Subscribers", perms.has("subscribers.view")],
    ["/newsroom/settings/categories", "Categories", perms.has("settings.manage")],
    ["/newsroom/settings/locations", "Regions & places", perms.has("settings.manage")],
    ["/newsroom/users", "Users", perms.has("users.manage")],
    ["/newsroom/roles", "Roles & permissions", perms.has("users.manage") || perms.has("roles.manage")],
    ["/newsroom/audit", "Audit log", perms.has("audit.view")],
    ["/newsroom/brand", "Brand system", true],
    ["/newsroom/account", "My account", true],
  ];
  return (
    <div className="md:flex">
      <aside className="bg-ink text-white md:fixed md:inset-y-0 md:flex md:w-60 md:flex-col">
        <div className="flex items-center justify-between p-4 md:block">
          <Link href="/newsroom/notifications" aria-label={`${unread} unread notifications`} className="relative float-right me-1 mt-1 text-xl md:hidden">🔔{unread > 0 && <span className="absolute -end-2 -top-1 rounded-full bg-red px-1.5 text-[10px] font-bold">{unread}</span>}</Link>
          <Link href="/newsroom" className="inline-block rounded bg-white p-1.5"><Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="h-8 w-auto" /></Link>
          <p className="text-xs font-black uppercase tracking-widest text-red md:mt-3">/ Newsroom</p>
        </div>
        <nav className="flex gap-1 overflow-x-auto px-2 pb-2 md:block md:flex-1 md:space-y-1 md:overflow-y-auto md:px-3">
          {nav.filter(([, , show]) => show).map(([href, label]) => (
            <Link key={href} href={href} className="block whitespace-nowrap rounded px-3 py-2 text-sm font-semibold hover:bg-red">{label}</Link>
          ))}
          <Link href="/" target="_blank" className="block whitespace-nowrap rounded px-3 py-2 text-sm text-white/70 hover:bg-white/10">View site ↗</Link>
        </nav>
        <div className="hidden border-t border-white/10 p-4 text-sm md:block">
          <p className="font-bold">{profile.display_name || profile.full_name || profile.email}</p>
          <p className="text-xs text-white/60">{roleName}{profile.languages.length ? ` · ${profile.languages.join(", ")}` : ""}</p>
          <form action={signOut}><button className="mt-2 text-xs text-white/70 underline hover:text-red">Sign out</button></form>
        </div>
      </aside>
      <main className="min-w-0 flex-1 p-4 md:ms-60 md:p-8">{children}</main>
    </div>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const tone: Record<string, string> = {
    draft: "bg-gray-200 text-gray-800", submitted: "bg-blue-100 text-blue-800", in_review: "bg-amber-100 text-amber-800",
    changes_requested: "bg-orange-100 text-orange-800", approved: "bg-emerald-100 text-emerald-800",
    scheduled: "bg-purple-100 text-purple-800", published: "bg-red text-white", unpublished: "bg-gray-700 text-white", archived: "bg-gray-100 text-gray-500",
  };
  return <span className={`inline-block rounded px-2 py-0.5 text-xs font-bold ${tone[status] ?? ""}`}>{status.replace("_", " ")}</span>;
}

export function PageTitle({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) {
  return <div className="mb-6 flex flex-wrap items-center justify-between gap-3"><h1 className="slash-title flex-1 text-2xl">{children}</h1>{action}</div>;
}
