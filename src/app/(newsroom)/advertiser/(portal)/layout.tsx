import Image from "next/image";
import Link from "next/link";
import { requireAdvertiser } from "@/lib/advertiser";
import { signOut } from "@/app/(newsroom)/newsroom/actions";

export const dynamic = "force-dynamic";

export default async function PortalLayout({ children }: { children: React.ReactNode }) {
  const { account } = await requireAdvertiser();
  const nav = [["/advertiser", "Dashboard"], ["/advertiser/campaigns/new", "+ New campaign"], ["/advertiser/invoices", "Invoices"], ["/advertiser/support", "Support"], ["/advertiser/account", "Account"]];
  return (
    <div>
      <header className="bg-ink text-white print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 p-3">
          <Link href="/advertiser" className="rounded bg-white p-1"><Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="h-7 w-auto" /></Link>
          <span className="text-xs font-black uppercase tracking-widest text-red">/ Advertise</span>
          <span className="ms-auto text-sm">{account.name}</span>
          <form action={signOut}><button className="text-xs underline">Sign out</button></form>
        </div>
        <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2 pb-2">{nav.map(([h, l]) => <Link key={h} href={h} className="whitespace-nowrap rounded px-3 py-1.5 text-sm font-semibold hover:bg-red">{l}</Link>)}</nav>
      </header>
      <main className="mx-auto max-w-6xl p-4 md:p-6">{children}</main>
    </div>
  );
}
