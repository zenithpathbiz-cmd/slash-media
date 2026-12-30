"use client";
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <div className="py-20 text-center">
      <p className="text-6xl font-black text-red">/</p>
      <p className="mt-4 text-lg">Something went wrong. · कुछ गड़बड़ हो गई।</p>
      <button onClick={reset} className="mt-6 rounded-full bg-ink px-6 py-3 font-bold text-white hover:bg-red">Try again</button>
    </div>
  );
}
