import Image from "next/image";
import Link from "next/link";
import { LoginForms } from "@/components/newsroom/LoginForms";

export const metadata = { title: "Advertise with SLASH — sign in" };

export default function AdvertiserLogin() {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border-t-8 border-red bg-white p-8 shadow-xl">
        <Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="mx-auto h-14 w-auto" priority />
        <h1 className="mt-6 text-center text-xl font-black uppercase tracking-wide">/ Advertiser portal</h1>
        <p className="mt-2 text-center text-sm text-gray-600">Book ads across 8 language editions and every district of Bihar, Jharkhand and UP. Track views and clicks, download invoices.</p>
        <LoginForms portal="advertiser" />
        <p className="mt-4 text-center text-sm"><Link href="/newsroom/forgot" className="text-gray-600 underline">Forgot password?</Link></p>
      </div>
    </main>
  );
}
