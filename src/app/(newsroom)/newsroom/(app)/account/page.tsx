import Link from "next/link";
import { PageTitle } from "@/components/newsroom/Shell";
import { PasswordForm, ProfileForm } from "@/components/newsroom/AccountForms";
import { requireNewsroom } from "@/lib/auth";
import { signOutEverywhere } from "../../actions";

export default async function Account() {
  const { db, profile, permissions, roleName, requiresMfa } = await requireNewsroom();
  const [{ data: factors }, { data: perms }] = await Promise.all([
    db.auth.mfa.listFactors(),
    db.from("permissions").select("code,name,module").order("sort_order"),
  ]);
  const verified = (factors?.totp ?? []).filter((f) => f.status === "verified");
  const card = "rounded-lg bg-white p-5 shadow-sm";
  return (
    <>
      <PageTitle>My account</PageTitle>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <section className={card}><h2 className="mb-3 font-black uppercase">Profile</h2><ProfileForm profile={profile} /></section>
          <section className={card}><h2 className="mb-3 font-black uppercase">Password</h2><PasswordForm /></section>
          <section className={card}>
            <h2 className="mb-2 font-black uppercase">Sessions</h2>
            <p className="mb-3 text-sm text-gray-600">Lost a phone or used a shared computer? Sign out everywhere, including this device.</p>
            <form action={signOutEverywhere}><button className="rounded-full border-2 border-red px-5 py-2 text-sm font-bold text-red hover:bg-red hover:text-white">Sign out of all devices</button></form>
          </section>
        </div>
        <div className="space-y-6">
          <section className={card}>
            <h2 className="mb-2 font-black uppercase">Access</h2>
            <dl className="space-y-1 text-sm">
              <div><dt className="inline text-gray-500">Email: </dt><dd className="inline">{profile.email}</dd></div>
              <div><dt className="inline text-gray-500">Role: </dt><dd className="inline font-bold">{roleName}</dd></div>
              <div><dt className="inline text-gray-500">Languages: </dt><dd className="inline">{profile.languages.length ? profile.languages.join(", ") : "All editions"}</dd></div>
              {profile.reporter_code && <div><dt className="inline text-gray-500">Reporter ID: </dt><dd className="inline font-mono">{profile.reporter_code}</dd></div>}
            </dl>
          </section>
          <section className={card}>
            <h2 className="mb-2 font-black uppercase">Two-step verification</h2>
            <p className="text-sm">{verified.length ? <span className="text-green-700">✓ On</span> : <span className="text-amber-700">Off</span>}{requiresMfa && " · required for your role"}</p>
            {!verified.length && <Link href="/newsroom/security" className="mt-3 inline-block rounded-full bg-red px-4 py-2 text-sm font-bold text-white">Turn on</Link>}
          </section>
          <section className={card}>
            <h2 className="mb-2 font-black uppercase">What you can do</h2>
            <ul className="space-y-1 text-sm">
              {(perms ?? []).filter((p) => permissions.has(p.code)).map((p) => <li key={p.code}>✓ {p.name}</li>)}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
