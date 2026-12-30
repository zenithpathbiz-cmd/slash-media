import Link from "next/link";
export default function NotFound() {
  return (
    <div className="py-20 text-center">
      <p className="font-[family-name:var(--font-display)] text-8xl font-black text-red">/404</p>
      <p className="mt-4 text-lg">This page could not be found. · यह पेज नहीं मिला।</p>
      <Link href="/" className="mt-6 inline-block rounded-full bg-ink px-6 py-3 font-bold text-white hover:bg-red">SLASH Home</Link>
    </div>
  );
}
