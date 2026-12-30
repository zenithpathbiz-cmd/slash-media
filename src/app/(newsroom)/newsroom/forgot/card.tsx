"use client";
import Image from "next/image";

export function AuthCardClient({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md rounded-lg border-t-8 border-red bg-white p-8 shadow-xl">
        <Image src="/slash-logo.png" alt="SLASH" width={640} height={224} className="mx-auto h-14 w-auto" priority />
        <h1 className="mt-6 text-center text-xl font-black uppercase tracking-wide">/ {title}</h1>
        <div className="mt-6">{children}</div>
      </div>
    </main>
  );
}
