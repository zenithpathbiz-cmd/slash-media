"use client";
export function PrintButton({ label = "Print / save as PDF" }: { label?: string }) {
  return <button type="button" onClick={() => window.print()} className="rounded-full border-2 border-ink px-5 py-2 font-bold print:hidden">{label}</button>;
}
